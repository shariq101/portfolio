"""Train a real-photo AP-10K model and export the essay's evidence bundle.

The task is side-profile orientation (left vs right) across four animal families:
feline, canine, equid and bovid.  A photograph enters the set only when the nose
is visibly offset from the centre of the visible shoulders/hips, so frontal and
rear-facing animals are not silently labelled as left or right.

Run on Kaggle with the AP-10K dataset attached.  The official train+val split is
used for training and the official test split is held out.  Every exported image
is a real photograph; the source image id and species are kept with every tile.
"""
from __future__ import annotations

import argparse
import glob
import json
import math
import os
import random
import sys
import time
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image, ImageDraw
from sklearn.metrics import balanced_accuracy_score, roc_auc_score
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision import transforms as T
from torchvision.models import ResNet18_Weights, resnet18
from torchvision.transforms import functional as TF

# Flip to True only in a copied smoke-test script.  The real run uses this file.
QUICK = False

FAMILIES = {
    "feline": {"cat", "bobcat", "cheetah", "jaguar", "king cheetah", "leopard",
               "lion", "panther", "snow leopard", "tiger"},
    "canine": {"dog", "wolf", "fox", "arctic fox"},
    "equid": {"horse", "zebra"},
    "bovid": {"cow", "sheep", "argali sheep", "bison", "buffalo", "antelope"},
}
FAMILY_NAMES = ("feline", "canine", "equid", "bovid")
SPECIES_TO_FAMILY = {s: f for f, members in FAMILIES.items() for s in members}
POSES = ("left", "right")
MEAN = (0.485, 0.456, 0.406)
STD = (0.229, 0.224, 0.225)
SOURCE = "AP-10K: A Benchmark for Animal Pose Estimation in the Wild"
LICENSE = "AP-10K, CC BY 4.0; Kaggle mirror imllti/ap-10k lists CC BY-SA 4.0"


# --------------------------------------------------------------------------- data
def find_root(explicit: str | None = None) -> Path:
    if explicit:
        return Path(explicit)
    for pattern in ("/kaggle/input/**/ap10k-train-split1.json",
                    "experiment/ap10k-meta/ap-10k/annotations/ap10k-train-split1.json"):
        for p in glob.glob(pattern, recursive=True):
            root = Path(p).parents[1]
            if (root / "data").exists():
                return root
    raise FileNotFoundError("AP-10K annotations/images not found; pass --root")


def crop_box(bbox, width, height, margin=0.10):
    x, y, w, h = bbox
    pad = margin * max(w, h)
    return (max(0, int(x - pad)), max(0, int(y - pad)),
            min(width, int(x + w + pad)), min(height, int(y + h + pad)))


def parse_split(root: Path, split: str) -> list[dict]:
    path = root / "annotations" / f"ap10k-{split}-split1.json"
    if not path.exists():
        raise FileNotFoundError(path)
    d = json.loads(path.read_text())
    cats = {c["id"]: c["name"] for c in d["categories"]}
    images = {im["id"]: im for im in d["images"]}
    per_image = defaultdict(list)
    for a in d["annotations"]:
        per_image[a["image_id"]].append(a)

    rows, dropped = [], Counter()
    for iid, anns in per_image.items():
        a = max(anns, key=lambda z: z["bbox"][2] * z["bbox"][3])
        species = cats[a["category_id"]]
        family = SPECIES_TO_FAMILY.get(species)
        if not family:
            dropped["other-family"] += 1
            continue
        kp = a.get("keypoints", [])
        if len(kp) < 51:
            dropped["no-keypoints"] += 1
            continue

        def pt(i):
            x, y, v = kp[3 * i:3 * i + 3]
            return float(x), float(y), int(v)

        nx, ny, nv = pt(2)
        body = [pt(i) for i in (5, 8, 11, 14)]
        body = [(x, y) for x, y, v in body if v]
        if nv == 0 or len(body) < 2:
            dropped["no-nose-or-body"] += 1
            continue
        bx = sum(x for x, y in body) / len(body)
        bw = max(float(a["bbox"][2]), 1.0)
        dx = nx - bx
        conf = abs(dx) / bw
        if conf < 0.18:
            dropped["frontal-or-ambiguous"] += 1
            continue
        im = images.get(iid)
        if not im:
            dropped["no-image-record"] += 1
            continue
        image_path = root / "data" / im["file_name"]
        if not image_path.exists():
            dropped["missing-file"] += 1
            continue
        pose = "left" if dx < 0 else "right"
        family_id = FAMILY_NAMES.index(family)
        pose_id = POSES.index(pose)
        rows.append({
            "family": family, "family_id": family_id, "pose": pose, "pose_id": pose_id,
            "cls": family_id * 2 + pose_id, "species": species,
            "image_id": int(iid), "image_path": str(image_path),
            "file_name": im["file_name"], "bbox": [int(v) for v in a["bbox"]],
            "keypoints": kp, "split": split, "conf": round(float(conf), 4),
        })
    print(f"[{split}] kept {len(rows)} side-profile photos; dropped {dict(dropped)}", flush=True)
    return rows


def crop_image(row: dict, size: int | None = None, margin: float = 0.10) -> Image.Image:
    im = Image.open(row["image_path"]).convert("RGB")
    return im.crop(crop_box(row["bbox"], im.width, im.height, margin)).resize(
        (size, size), Image.Resampling.LANCZOS) if size else im.crop(
        crop_box(row["bbox"], im.width, im.height, margin))


class AP10KDataset(Dataset):
    def __init__(self, rows, train=False, cache=None):
        self.rows = rows
        self.train = train
        self.cache = cache
        self.train_tf = T.Compose([
            T.RandomResizedCrop(160, scale=(0.72, 1.0), ratio=(0.86, 1.16)),
            T.RandomRotation(8, fill=(124, 116, 104)),
            T.ColorJitter(brightness=0.18, contrast=0.18, saturation=0.18, hue=0.04),
            T.ToTensor(), T.Normalize(MEAN, STD),
        ])
        self.val_tf = T.Compose([
            T.Resize(176), T.CenterCrop(160),
            T.ToTensor(), T.Normalize(MEAN, STD),
        ])

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, i):
        row = self.rows[i]
        img = Image.fromarray(self.cache[i]) if self.cache is not None else crop_image(row, 192)
        y = row["cls"]
        if self.train:
            if random.random() < 0.5:
                img = TF.hflip(img)
                y = row["family_id"] * 2 + (1 - row["pose_id"])
            x = self.train_tf(img)
        else:
            x = self.val_tf(img)
        return x, torch.tensor(y, dtype=torch.long), i


def cache_rows(rows, size=192):
    print(f"caching {len(rows)} photo crops at {size}px...", flush=True)
    out = []
    for i, row in enumerate(rows):
        out.append(np.asarray(crop_image(row, size)))
        if (i + 1) % 500 == 0:
            print("  cached", i + 1, flush=True)
    return out


# --------------------------------------------------------------------------- model
class Net(nn.Module):
    def __init__(self, units=32, pretrained=True):
        super().__init__()
        weights = ResNet18_Weights.IMAGENET1K_V1 if pretrained else None
        try:
            backbone = resnet18(weights=weights)
        except Exception as exc:  # no internet for the initial weights
            print("pretrained weights unavailable, falling back to random init:", exc, flush=True)
            backbone = resnet18(weights=None)
        backbone.fc = nn.Identity()
        self.backbone = backbone
        self.units = nn.Linear(512, units)
        self.hidden = nn.Linear(units, units)
        self.out = nn.Linear(units, 8)
        self.pose_out = nn.Linear(units, 2)

    def forward(self, x, return_parts=False):
        f = self.backbone(x)
        u = F.relu(self.units(f))
        h = F.relu(self.hidden(u))
        logits = self.out(h)
        if return_parts:
            return logits, u, h
        return logits


@dataclass
class Run:
    name: str
    units: int
    net: Net
    metrics: dict
    probe_u: np.ndarray
    checkpoints: list[dict] = field(default_factory=list)


def pick_device():
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def evaluate(net, ds, device, batch_size=128):
    net.eval()
    ys, ps = [], []
    with torch.no_grad():
        for i in range(0, len(ds), batch_size):
            xb = torch.stack([ds[j][0] for j in range(i, min(i + batch_size, len(ds)))]).to(device)
            yb = torch.tensor([ds.rows[j]["cls"] for j in range(i, min(i + batch_size, len(ds)))], device=device)
            ps.extend(net(xb).argmax(1).cpu().tolist())
            ys.extend(yb.cpu().tolist())
    ys, ps = np.asarray(ys), np.asarray(ps)
    per_class = {}
    for c in range(8):
        m = ys == c
        per_class[FAMILY_NAMES[c // 2] + "-" + POSES[c % 2]] = round(float((ps[m] == c).mean()), 4) if m.any() else None
    return {
        "acc": round(float((ps == ys).mean()), 4),
        "balanced_acc": round(float(balanced_accuracy_score(ys, ps)), 4),
        "pose_acc": round(float((ps % 2 == ys % 2).mean()), 4),
        "family_acc": round(float((ps // 2 == ys // 2).mean()), 4),
        "per_class": per_class,
    }


@torch.no_grad()
def activations(net, ds, device, batch_size=128):
    net.eval()
    out = []
    for i in range(0, len(ds), batch_size):
        xb = torch.stack([ds[j][0] for j in range(i, min(i + batch_size, len(ds)))]).to(device)
        _, u, _ = net(xb, return_parts=True)
        out.append(u.cpu().numpy())
    return np.concatenate(out, 0)


@torch.no_grad()
def hidden(net, ds, device, batch_size=128):
    net.eval()
    out = []
    for i in range(0, len(ds), batch_size):
        xb = torch.stack([ds[j][0] for j in range(i, min(i + batch_size, len(ds)))]).to(device)
        _, _, h = net(xb, return_parts=True)
        out.append(h.cpu().numpy())
    return np.concatenate(out, 0)


def train_run(name, units, train_ds, test_ds, probe_ds, epochs, seed, device,
              pose_aux=1.0, quick=False):
    torch.manual_seed(seed)
    if device.type == "cuda":
        torch.cuda.manual_seed_all(seed)
    net = Net(units=units, pretrained=True).to(device)
    head = list(net.units.parameters()) + list(net.hidden.parameters()) + list(net.out.parameters()) + list(net.pose_out.parameters())
    opt = torch.optim.AdamW([
        {"params": net.backbone.parameters(), "lr": 1.5e-4},
        {"params": head, "lr": 1e-3},
    ], weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs, eta_min=1e-5)
    scaler = torch.amp.GradScaler("cuda", enabled=(device.type == "cuda"))
    labels = [r["cls"] for r in train_ds.rows]
    counts = Counter(labels)
    weights = [1.0 / counts[y] for y in labels]
    sampler = WeightedRandomSampler(weights, num_samples=len(weights), replacement=True)
    train_loader = DataLoader(train_ds, batch_size=64, sampler=sampler, num_workers=0,
                              pin_memory=(device.type == "cuda"))
    checkpoints = []
    ckpt_epochs = {1, 3, 6, 10, epochs} if not quick else {1, 2}
    t0 = time.time()
    for ep in range(1, epochs + 1):
        net.train()
        total = 0.0
        for xb, yb, _ in train_loader:
            xb, yb = xb.to(device, non_blocking=True), yb.to(device, non_blocking=True)
            opt.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                logits, u, _ = net(xb, return_parts=True)
                loss = F.cross_entropy(logits, yb, label_smoothing=0.05)
                loss = loss + pose_aux * F.cross_entropy(net.pose_out(u), yb % 2)
            scaler.scale(loss).backward()
            scaler.step(opt)
            scaler.update()
            total += float(loss.detach()) * len(yb)
        sched.step()
        metrics = evaluate(net, test_ds, device)
        print(f"[{name} {units}u] epoch {ep:02d}/{epochs}  loss {total/len(train_ds):.4f}  "
              f"acc {metrics['acc']:.1%}  pose {metrics['pose_acc']:.1%}  "
              f"fam {metrics['family_acc']:.1%}  {time.time()-t0:.0f}s", flush=True)
        if ep in ckpt_epochs:
            u = activations(net, probe_ds, device)
            checkpoints.append({"epoch": ep, "acc": metrics["acc"], "units": u,
                                "pose_acc": metrics["pose_acc"]})
    net.eval()
    metrics = evaluate(net, test_ds, device)
    probe_u = activations(net, probe_ds, device)
    return Run(name, units, net, metrics, probe_u, checkpoints)


# --------------------------------------------------------------------------- analysis
def top_idx(a, k=6):
    a = np.asarray(a)
    return [(int(i), float(a[i])) for i in np.argsort(a)[::-1][:k]]


def unit_stats(u, ds):
    y = np.asarray([r["cls"] for r in ds.rows])
    pose = y % 2
    rows = []
    for k in range(u.shape[1]):
        a = u[:, k]
        try:
            p_auc = max(roc_auc_score(pose, a), 1 - roc_auc_score(pose, a))
        except ValueError:
            p_auc = 0.5
        cat_scores = {}
        for c, fam in enumerate(FAMILY_NAMES):
            lab = (y // 2 == c).astype(int)
            try:
                auc = max(roc_auc_score(lab, a), 1 - roc_auc_score(lab, a))
            except ValueError:
                auc = 0.5
            cat_scores[fam] = round(float(auc), 3)
        cat_auc = max(cat_scores.values())
        means = [float(a[y == c].mean()) for c in range(8)]
        top_cat = max(range(4), key=lambda c: max(means[2 * c], means[2 * c + 1]))
        pref = "left" if means[2 * top_cat] > means[2 * top_cat + 1] else "right"
        if p_auc >= 0.8 and cat_auc < 0.72:
            job = "pose"
        elif cat_auc >= 0.8 and p_auc < 0.72:
            job = "category"
        elif p_auc >= 0.72 and cat_auc >= 0.72:
            job = "mixed"
        else:
            job = "unclear"
        rows.append({
            "id": k, "pose_auc": round(float(p_auc), 3),
            "cat_auc": round(float(cat_auc), 3), "cat_aucs": cat_scores,
            "means": [round(v, 3) for v in means], "job": job, "pref": pref,
            "mean": round(float(a.mean()), 4), "max": round(float(a.max()), 4),
            "min": round(float(a.min()), 4),
        })
    return rows


def hero_score(stats):
    best, best_s = None, -1.0
    for s in stats:
        if s["pose_auc"] < 0.90:
            continue
        covered = 0
        for c in range(4):
            p, r = s["means"][2 * c], s["means"][2 * c + 1]
            if abs(p - r) > 0.15 * (s["max"] - s["min"] + 1e-6) and ((p > r) == (s["pref"] == "left")):
                covered += 1
        score = s["pose_auc"] * 2 + covered - 0.4 * s["cat_auc"]
        if score > best_s:
            best, best_s = s, score
    if best is None:
        best = max(stats, key=lambda s: s["pose_auc"] - 0.25 * s["cat_auc"])
    return best


def gradcam(net, ds, i, unit, device, grid=12):
    net.eval()
    x = ds[i][0].unsqueeze(0).to(device).clone().requires_grad_(True)
    f = net.backbone(x)
    u = F.relu(net.units(f))
    u[0, unit].backward()
    grad = x.grad.detach()[0].abs().mean(0).cpu().numpy()
    h, w = grad.shape
    cell = h // grid
    cam = grad[:cell * grid, :cell * grid].reshape(grid, cell, grid, cell).mean((1, 3))
    cam = (cam - cam.min()) / (cam.max() - cam.min() + 1e-8)
    return [[round(float(v), 3) for v in row] for row in cam]


# --------------------------------------------------------------------------- export
class Exporter:
    def __init__(self, out_dir: Path):
        self.out_dir = out_dir
        self.out_dir.mkdir(parents=True, exist_ok=True)
        self.used = {}
        self.entries = {}

    def add(self, ds, i, prefix="e"):
        key = (prefix, i)
        if key in self.used:
            return self.used[key]
        row = ds.rows[i]
        path = f"assets/instances/{prefix}{row['image_id']:06d}.webp"
        img = crop_image(row, 144)
        img.save(self.out_dir / Path(path).name, "WEBP", quality=88, method=6)
        self.used[key] = path
        self.entries[path] = {
            "cls": row["cls"], "act": None, "source_id": row["image_id"],
            "species": row["species"], "family": row["family"], "pose": row["pose"],
            "license": LICENSE,
        }
        return path

    def item(self, ds, i, act):
        row = ds.rows[i]
        path = self.add(ds, i, "e")
        self.entries[path]["act"] = round(float(act), 3)
        return {"img": path, "act": round(float(act), 3), "cls": row["cls"],
                "source_id": row["image_id"], "species": row["species"]}

    def top(self, ds, a, k=6):
        return [self.item(ds, i, v) for i, v in top_idx(a, k)]

    def per_class(self, ds, a, k=3):
        y = np.asarray([r["cls"] for r in ds.rows])
        out = []
        for c in range(8):
            idx = np.where(y == c)[0]
            order = idx[np.argsort(a[idx])[::-1]][:k]
            out.append([self.item(ds, int(i), a[i]) for i in order])
        return out


# --------------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=None)
    ap.add_argument("--out", default="/kaggle/working/out-noaux/experiment.json")
    ap.add_argument("--assets", default="/kaggle/working/out-noaux/assets/instances")
    ap.add_argument("--epochs", type=int, default=12)
    ap.add_argument("--pose-aux", type=float, default=0.0)
    ap.add_argument("--models", default="medium")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--quick", action="store_true")
    args = ap.parse_args()
    quick = args.quick or QUICK
    if quick:
        args.epochs, args.models = 2, "medium"
        args.out = "/kaggle/working/out-smoke/experiment.json"
        args.assets = "/kaggle/working/out-smoke/assets/instances"
    if not torch.cuda.is_available():
        print("WARNING: CUDA is not available; this will be slow", flush=True)

    root = find_root(args.root)
    print("dataset root", root, "device", torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu", flush=True)
    train_rows, test_rows = [], []
    for split in ("train", "val"):
        train_rows.extend(parse_split(root, split))
    test_rows = parse_split(root, "test")
    # de-duplicate any repeated image ids, keeping the first row
    seen = set()
    train_rows = [r for r in train_rows if not (r["image_id"] in seen or seen.add(r["image_id"]))]
    seen = set()
    test_rows = [r for r in test_rows if not (r["image_id"] in seen or seen.add(r["image_id"]))]

    if quick:
        rng = random.Random(3)
        train_rows = [r for c in range(8) for r in rng.sample([x for x in train_rows if x["cls"] == c], min(30, sum(x["cls"] == c for x in train_rows)))]
        test_rows = [r for c in range(8) for r in rng.sample([x for x in test_rows if x["cls"] == c], min(10, sum(x["cls"] == c for x in test_rows)))]
    print("train", len(train_rows), "test", len(test_rows), flush=True)
    print("train classes", dict(sorted(Counter(r["cls"] for r in train_rows).items())), flush=True)
    print("test classes", dict(sorted(Counter(r["cls"] for r in test_rows).items())), flush=True)

    train_cache = cache_rows(train_rows)
    test_cache = cache_rows(test_rows)
    train_ds = AP10KDataset(train_rows, train=True, cache=train_cache)
    test_ds = AP10KDataset(test_rows, train=False, cache=test_cache)
    probe_rows = []
    by = defaultdict(list)
    for r in test_rows:
        by[r["cls"]].append(r)
    for c in range(8):
        probe_rows.extend(random.Random(11 + c).sample(by[c], min(16, len(by[c]))))
    probe_ds = AP10KDataset(probe_rows, train=False)
    print("probe", len(probe_rows), flush=True)

    configs = {"narrow": 6, "medium": 32, "wide": 96}
    chosen = [m for m in args.models.split(",") if m in configs]
    runs = {}
    device = pick_device()
    for name in chosen:
        epochs = args.epochs
        runs[name] = train_run(name, configs[name], train_ds, test_ds, probe_ds, epochs,
                               args.seed, device, args.pose_aux, quick)
    print("trained", ", ".join(runs), flush=True)

    ex = Exporter(Path(args.assets))
    data = {"meta": {}, "classes": [], "images": {}, "units": {}, "scale": {},
            "tracked": {}, "heat": [], "dataset": []}
    for cid in range(8):
        idx = np.where(np.asarray([r["cls"] for r in test_rows]) == cid)[0][:4]
        data["dataset"].append({
            "cls": cid, "category": FAMILY_NAMES[cid // 2], "pose": POSES[cid % 2],
            "items": [{"img": ex.add(test_ds, int(i), "d"), "act": None,
                       "source_id": test_rows[int(i)]["image_id"],
                       "species": test_rows[int(i)]["species"]} for i in idx],
        })
        data["classes"].append({"id": cid, "category": FAMILY_NAMES[cid // 2],
                                "pose": POSES[cid % 2],
                                "name": f"{POSES[cid % 2]} {FAMILY_NAMES[cid // 2]}"})

    med = runs.get("medium", next(iter(runs.values())))
    for name, run in runs.items():
        u = activations(run.net, test_ds, device)
        stats = unit_stats(u, test_ds)
        h = hidden(run.net, test_ds, device)
        W = run.net.hidden.weight.detach().cpu().numpy()
        units = []
        for s in stats:
            k = s["id"]
            item = dict(s)
            item["pos"] = ex.top(test_ds, u[:, k], 6)
            item["neg"] = ex.top(test_ds, -u[:, k], 6)
            item["per_class"] = ex.per_class(test_ds, u[:, k], 3)
            w = W[:, k]
            readers = np.argsort(w)[::-1][:4]
            item["readers"] = [{"id": int(r), "w": round(float(w[r]), 3),
                                "pos": ex.top(test_ds, h[:, r], 3)} for r in readers]
            corr = np.nan_to_num(np.corrcoef(u.T)[k], nan=0.0)
            corr[k] = -9
            item["neighbours"] = [{"id": int(j), "r": round(float(corr[j]), 3)}
                                  for j in np.argsort(corr)[::-1][:5]]
            units.append(item)
        data["units"][name] = units
        data["scale"][name] = {
            "n_units": run.units, "acc": run.metrics["acc"],
            "balanced_acc": run.metrics["balanced_acc"],
            "params": int(sum(p.numel() for p in run.net.parameters())),
            "counts": {j: sum(1 for s in stats if s["job"] == j)
                       for j in ["pose", "category", "mixed", "unclear"]},
            "pose_units": sum(1 for s in stats if s["job"] == "pose"),
        }

    med_stats = data["units"]["medium"]
    hero = hero_score([s for s in med_stats if isinstance(s["pose_auc"], float)])
    hero_id = hero["id"]
    med_u = activations(med.net, test_ds, device)
    data["hero"] = hero_id
    data["meta"] = {
        "dataset": "AP-10K", "source": SOURCE, "license": LICENSE,
        "url": "https://github.com/AlexTheBad/AP-10K",
        "task": "side-profile orientation (left/right) across four animal families",
        "train": len(train_rows), "test": len(test_rows),
        "epochs": args.epochs, "seed": args.seed,
        "acc": med.metrics["acc"], "balanced_acc": med.metrics["balanced_acc"],
        "params": int(sum(p.numel() for p in med.net.parameters())),
        "device": str(device), "pose_aux": args.pose_aux,
        "backbone": "ResNet-18, ImageNet-pretrained",
        "families": list(FAMILY_NAMES), "poses": list(POSES),
        "train_counts": {f"{FAMILY_NAMES[c//2]}-{POSES[c%2]}": int((np.asarray([r['cls'] for r in train_rows]) == c).sum()) for c in range(8)},
        "test_counts": {f"{FAMILY_NAMES[c//2]}-{POSES[c%2]}": int((np.asarray([r['cls'] for r in test_rows]) == c).sum()) for c in range(8)},
        "per_class": med.metrics["per_class"],
        "hero_pos": ex.top(test_ds, med_u[:, hero_id], 8),
        "hero_neg": ex.top(test_ds, -med_u[:, hero_id], 8),
        "hero_per_class": ex.per_class(test_ds, med_u[:, hero_id], 3),
        "heat": [],
    }

    # six examples: left and right across three families
    pick = []
    ytest = np.asarray([r["cls"] for r in test_rows])
    for cid in (0, 2, 4, 1, 3, 5):
        idx = np.where(ytest == cid)[0]
        pick.append(int(idx[np.argmax(med_u[idx, hero_id])]))
    for i in pick:
        row = test_rows[i]
        data["heat"].append({
            "img": ex.add(test_ds, i, "h"),
            "cls": row["cls"], "act": round(float(med_u[i, hero_id]), 3),
            "cam": gradcam(med.net, test_ds, i, hero_id, device),
            "source_id": row["image_id"], "species": row["species"],
        })

    checkpoints = []
    final_probe = med.probe_u[:, hero_id]
    for c in med.checkpoints:
        cc = np.corrcoef(c["units"].T, final_probe)[-1, :-1]
        k = int(np.nanargmax(np.abs(cc)))
        checkpoints.append({
            "epoch": c["epoch"], "acc": round(c["acc"], 4),
            "pose_acc": round(c["pose_acc"], 4),
            "corr": round(float(cc[k]), 3), "unit": k,
            "pos": ex.top(probe_ds, c["units"][:, k], 6),
            "neg": ex.top(probe_ds, -c["units"][:, k], 6),
        })
    data["tracked"] = {"hero": hero_id, "checkpoints": checkpoints}
    data["hero_unit"] = next(u for u in med_stats if u["id"] == hero_id)
    data["images"] = ex.entries

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, separators=(",", ":")))
    summary = {
        "dataset": "AP-10K", "train": len(train_rows), "test": len(test_rows),
        "hero": {k: hero[k] for k in ("id", "pose_auc", "cat_auc", "pref", "job")},
        "scale": {k: {kk: vv for kk, vv in v.items()} for k, v in data["scale"].items()},
        "test_metrics": {k: runs[k].metrics for k in runs},
        "device": str(device), "epochs": args.epochs, "pose_aux": args.pose_aux,
    }
    (out.parent / "summary.json").write_text(json.dumps(summary, indent=2))
    print("hero", summary["hero"], flush=True)
    print("scale", {k: v["counts"] for k, v in data["scale"].items()}, flush=True)
    print("wrote", out, out.stat().st_size // 1024, "KB,", len(data["images"]), "images", flush=True)


if __name__ == "__main__":
    main()
