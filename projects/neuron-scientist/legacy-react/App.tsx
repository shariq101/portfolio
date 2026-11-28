import { useEffect, useState } from "react";
import { useRun } from "./data";
import Overview from "./pages/Overview";
import NeuronPage from "./pages/Neuron";
import Ledger from "./pages/Ledger";
import Method from "./pages/Method";
import Campaign from "./pages/Campaign";
import GroupsPage from "./pages/Groups";
import AlexNetPage from "./pages/AlexNet";
import TestsPage from "./pages/Tests";

type Route = { name: "overview" | "neuron" | "ledger" | "method" | "campaign" | "groups" | "alexnet" | "tests"; id?: string };

function parseHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, "");
  if (h.startsWith("neuron/")) return { name: "neuron", id: decodeURIComponent(h.slice(7)) };
  if (h === "ledger") return { name: "ledger" };
  if (h === "groups") return { name: "groups" };
  if (h === "alexnet") return { name: "alexnet" };
  if (h === "tests") return { name: "tests" };
  if (h === "method") return { name: "method" };
  if (h === "campaign") return { name: "campaign" };
  return { name: "overview" };
}

const NAV = [
  ["#/", "Gallery", "overview"],
  ["#/groups", "Constellations", "groups"],
  ["#/alexnet", "AlexNet", "alexnet"],
  ["#/tests", "Tests", "tests"],
  ["#/ledger", "Ledger", "ledger"],
  ["#/method", "Method", "method"],
  ["#/campaign", "Campaign", "campaign"],
] as const;

export default function App() {
  const [route, setRoute] = useState<Route>(parseHash);
  const { data: run } = useRun();

  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash());
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <div className="app">
      <header className="site-head">
        <a className="wordmark" href="#/">
          <span className="wordmark-mark">◉</span>
          <span>Neuron<em>Scientist</em></span>
        </a>
        <nav className="site-nav">
          {NAV.map(([href, label, key]) => (
            <a key={href} href={href} className={route.name === key ? "active" : ""}>{label}</a>
          ))}
        </nav>
        <div className="head-meta">
          <span className="measured-dot" />
          <span className="mono">{run ? run.model.model.split("/").pop() : "measured artifacts"}</span>
          <span className="head-sep" />
          <span className="mono">{run ? "100% coverage" : "loading"}</span>
        </div>
      </header>

      <main>
        {route.name === "overview" && <Overview />}
        {route.name === "neuron" && route.id && <NeuronPage id={route.id} />}
        {route.name === "groups" && <GroupsPage />}
        {route.name === "alexnet" && <AlexNetPage />}
        {route.name === "tests" && <TestsPage />}
        {route.name === "ledger" && <Ledger />}
        {route.name === "method" && <Method />}
        {route.name === "campaign" && <Campaign />}
      </main>

      <footer className="site-foot">
        <div>
          <span className="wordmark-mark">◉</span> Neuron Scientist
          <span className="foot-sep">/</span>
          <span className="mono">measured, not illustrated</span>
        </div>
        <div className="foot-right">
          <a href="#/method">Method</a>
          <a href="#/campaign">Campaign</a>
          <span className="mono">v0.1</span>
        </div>
      </footer>
    </div>
  );
}
