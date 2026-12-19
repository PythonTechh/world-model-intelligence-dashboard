"use client";

import { Boxes, Cpu, Gamepad2, Orbit, ScanEye, ShieldCheck } from "lucide-react";
import { useDashboard } from "@/lib/dashboard-context";
import WorldModelDemo from "../WorldModelDemo";

const WHY = [
  {
    icon: Orbit,
    title: "Robots and autonomous systems",
    text: "A robot or vehicle that can predict how the world will evolve can plan before it acts. World models give machines an imagination — the ability to rehearse outcomes internally instead of learning everything by trial and error in the physical world.",
  },
  {
    icon: ShieldCheck,
    title: "Safer, cheaper training",
    text: "Training and testing agents inside generated worlds is faster, cheaper and safer than real-world experimentation. Infinite scenarios — rare, dangerous or novel — can be simulated on demand.",
  },
  {
    icon: Gamepad2,
    title: "Interactive media",
    text: "Prompt-to-world generation points toward games, film and virtual environments that are created generatively and explored in real time — worlds that respond and persist rather than play back.",
  },
  {
    icon: Boxes,
    title: "Scientific and industrial simulation",
    text: "Networks, factories, energy grids and climate systems can be modeled as evolving systems — supporting forecasting, optimization and what-if analysis across the physical economy.",
  },
];

const SIGNALS = [
  {
    title: "Real-time interactivity",
    text: "Worlds must render and respond as the user or an agent acts — not just play back a clip.",
  },
  {
    title: "Long-horizon consistency",
    text: "Scenes, objects and physics must stay coherent over minutes, not seconds. Memory and object permanence are the hard part.",
  },
  {
    title: "Physics plausibility",
    text: "Collisions, fluids, materials and light should behave the way the physical world does — enough for training to transfer.",
  },
  {
    title: "Action controllability",
    text: "Users and agents must be able to intervene: steer the camera, move objects, change events — and see plausible consequences.",
  },
  {
    title: "Sim-to-real transfer",
    text: "Skills learned inside the model should hold in reality. The closer the simulation, the more valuable every trained episode.",
  },
  {
    title: "Compute economics",
    text: "World models are video-scale systems. Who can serve them cheaply at interactive latency shapes who can deploy them.",
  },
];

export default function AboutView() {
  const { navigate } = useDashboard();

  return (
    <div className="space-y-14">
      <section className="grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            What is a world model?
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400">
            A world model is an AI system that learns how the world behaves — how scenes unfold, how
            objects interact, how events cause other events — well enough to predict what happens
            next, including in response to actions it has never taken before.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            Where a chatbot answers in language, a world model answers in space, time and action. It
            is the missing piece for machines that operate in the physical world, and the foundation
            for simulations rich enough to train, test and entertain inside.
          </p>
          <p className="mt-6 text-xs text-zinc-600">
            This dashboard tracks the companies building that capability — from frontier labs to
            application startups — across 129 records with tiers, evidence confidence, technology
            categories and geography.
          </p>
        </div>
        <WorldModelDemo />
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Why it matters
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {WHY.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-lg border border-white/5 bg-zinc-900/30 p-5">
              <Icon className="h-4 w-4 text-zinc-500" />
              <h3 className="mt-3 text-sm font-medium text-zinc-100">{title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          What separates a real world model
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SIGNALS.map(({ title, text }) => (
            <div key={title} className="rounded-lg border border-white/5 bg-zinc-900/30 p-4">
              <p className="text-sm font-medium text-zinc-100">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-500">{text}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-zinc-600">
          These are also the axes of the technical qualification framework used across this
          dashboard: records are scored on documentation and verification quality, never on hype.
        </p>
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          From research to industry
        </h2>
        <div className="mt-4 space-y-3 text-xs leading-relaxed text-zinc-400">
          <p>
            <strong className="text-zinc-200">Model-based learning.</strong> The idea is old —
            agents that learn a model of their environment plan with it. What changed is scale:
            video and 3D data became abundant enough to learn general world dynamics.
          </p>
          <p>
            <strong className="text-zinc-200">Video as a world simulator.</strong> Large video
            generation models demonstrated emergent physics and object permanence, reframing video
            generation itself as world simulation research.
          </p>
          <p>
            <strong className="text-zinc-200">Interactive worlds.</strong> Labs like Google
            DeepMind (Genie) and startups like Decart and Odyssey turned one-shot clips into
            explorable, persistent environments you can walk through and steer.
          </p>
          <p>
            <strong className="text-zinc-200">Predictive world models.</strong> Joint-embedding
            approaches (Meta's V-JEPA line) learn abstract physical representations for planning —
            trading pixel fidelity for physical understanding.
          </p>
          <p>
            <strong className="text-zinc-200">Application and infrastructure layers.</strong>
            Robotics, autonomous driving, industrial monitoring and creative tools consume world
            models, while inference platforms make them deployable in real time.
          </p>
        </div>
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          How to read this dashboard
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-white/5 bg-zinc-900/30 p-4">
            <p className="text-sm font-medium text-zinc-100">Classification</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              Every company carries the workbook's relevance tier — Core (primary positioning is
              world models), Adjacent (physical-AI ecosystem players) and Unverified (hidden by
              default until confirmed).
            </p>
          </div>
          <div className="rounded-lg border border-white/5 bg-zinc-900/30 p-4">
            <p className="text-sm font-medium text-zinc-100">World-model focus</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              A reviewed flag separating companies that actually build world models from adjacent
              enablers. The reasoning is shown on every profile.
            </p>
          </div>
          <div className="rounded-lg border border-white/5 bg-zinc-900/30 p-4">
            <p className="text-sm font-medium text-zinc-100">Technical qualification</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              A 0–100 evidence score built from documentation and verification quality — confidence,
              founding data, links, technical depth and disclosed funding.
            </p>
          </div>
          <div className="rounded-lg border border-white/5 bg-zinc-900/30 p-4">
            <p className="text-sm font-medium text-zinc-100">Your private scouting</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              Watchlists and notes live only in your browser. Export them as JSON to move between
              devices; nothing is uploaded anywhere.
            </p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate("overview")}
            className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10"
          >
            Open the dashboard
          </button>
          <button
            type="button"
            onClick={() => navigate("companies")}
            className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10"
          >
            Browse 129 companies
          </button>
          <button
            type="button"
            onClick={() => navigate("methodology")}
            className="rounded-md border border-white/10 px-3 py-2 text-xs font-medium text-zinc-400 hover:bg-white/5"
          >
            Read the methodology
          </button>
        </div>
      </section>
    </div>
  );
}
