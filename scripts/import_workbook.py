#!/usr/bin/env python3
"""
Reproducible importer: Excel workbook -> static JSON datasets.

Regenerates the four JSON files consumed by the dashboard:

  public/data/companies.json
  public/data/technology-categories.json
  public/data/geography.json
  public/data/research-sources.json

Usage:
  python scripts/import_workbook.py [path/to/workbook.xlsx]

Defaults to dataset/world_models_company_landscape_with_founding_years.xlsx.
Requires: openpyxl  (pip install openpyxl)

The importer preserves the workbook's original classifications, evidence
confidence, source URLs and research text verbatim. The only derived fields are
explicitly marked as derived (normalised geography, numeric founding year,
technology category assignment) and are deterministic rule-based mappings of the
original text - nothing is fabricated.

Known workbook quirk handled here: eight rows (the late-appended India batch)
are missing one cell in the "Output / Representation" position, which shifts
every later column one position to the left (Target Markets holds the
verification date, Last Verified holds the confidence tier, Confidence holds a
combined tier+note string). The importer detects this pattern per row and
repairs the alignment; all original text is preserved.
"""

from __future__ import annotations

import json
import re
import sys
from collections import Counter, OrderedDict
from datetime import date
from pathlib import Path

import openpyxl

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_WORKBOOK = REPO_ROOT / "dataset" / "world_models_company_landscape_with_founding_years.xlsx"
OUT_DIR = REPO_ROOT / "public" / "data"

# ---------------------------------------------------------------------------
# Column mapping (Company Landscape sheet)
# ---------------------------------------------------------------------------
COLS = {
    "id": 0,
    "company": 1,
    "hq_geography": 2,
    "primary_area": 3,
    "what_they_are_building": 4,
    "potential_opportunity": 5,
    "website": 6,
    "relevance_tier": 7,
    "verification_notes": 8,
    "linkedin_raw": 9,
    "founders": 10,
    "founded_raw": 11,
    "funding_investors": 12,
    "latest_valuation": 13,
    "key_products": 14,
    "technical_approach": 15,
    "input_modalities": 16,
    "output_representation": 17,
    "target_markets": 18,
    "research_github": 19,
    "hiring_careers": 20,
    "last_verified": 21,
    "confidence": 22,
    "founding_year_notes": 23,
}

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
YEAR_RE = re.compile(r"\b(19|20)\d{2}\b")
TIER_RE = re.compile(r"^(High|Medium|Low)$")

# Editorial annotations embedded in HQ text (e.g. "India (city to verify)")
# are not geography; strip them instead of displaying unverifiable qualifiers.
HQ_ANNOTATION_RE = re.compile(r"\s*\([^)]*verify[^)]*\)\s*", re.IGNORECASE)


def clean_hq(hq: str) -> str:
    cleaned = HQ_ANNOTATION_RE.sub(" ", hq)
    return re.sub(r"\s{2,}", " ", cleaned).strip(" ,") or hq.strip()

# ---------------------------------------------------------------------------
# Geography normalisation (derived field - rule based, deterministic)
# ---------------------------------------------------------------------------
COUNTRY_RULES: list[tuple[str, str]] = [
    ("United States", "United States"),
    ("United Kingdom", "United Kingdom"),
    ("Bengaluru", "India"),
    ("India", "India"),
    ("China", "China"),
    ("Germany", "Germany"),
    ("France", "France"),
    ("Sweden", "Sweden"),
    ("Canada", "Canada"),
    ("Poland", "Poland"),
    ("Israel", "Israel"),
    ("Estonia", "Estonia"),
    ("United Arab Emirates", "United Arab Emirates"),
    ("Abu Dhabi", "United Arab Emirates"),
    ("UAE", "United Arab Emirates"),
    ("Saudi Arabia", "Saudi Arabia"),
    ("USA", "United States"),
    ("Netherlands", "Netherlands"),
    ("Norway", "Norway"),
    ("Denmark", "Denmark"),
    ("Switzerland", "Switzerland"),
    ("Japan", "Japan"),
    ("South Korea", "South Korea"),
    ("Singapore", "Singapore"),
    ("Australia", "Australia"),
    ("Spain", "Spain"),
    ("Italy", "Italy"),
    ("Finland", "Finland"),
    ("Austria", "Austria"),
    ("Ireland", "Ireland"),
    ("Belgium", "Belgium"),
]

REGION_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("North America", ("United States", "Canada")),
    ("Europe", (
        "United Kingdom", "Germany", "France", "Sweden", "Poland",
        "Netherlands", "Norway", "Denmark", "Switzerland", "Spain",
        "Italy", "Finland", "Austria", "Ireland", "Belgium", "Estonia",
    )),
    ("Middle East", ("Israel", "United Arab Emirates", "Saudi Arabia")),
    ("Asia-Pacific", ("China", "India", "Japan", "South Korea", "Singapore", "Australia")),
]

MULTI_HINTS = ("/", " and ", "global")
PAN_REGIONAL = "Pan-regional / Unspecified"
UNRESOLVED = "Unverified"


def normalise_countries(hq: str) -> list[str]:
    """Extract the set of countries named in the raw HQ string."""
    found: list[str] = []
    for needle, country in COUNTRY_RULES:
        if needle in hq and country not in found:
            found.append(country)
    return found


def resolve_region(countries: list[str], hq: str) -> str:
    if len(countries) > 1:
        return "Multiple regions"
    if countries:
        c = countries[0]
        for region, members in REGION_RULES:
            if c in members:
                return region
        return PAN_REGIONAL
    lowered = hq.lower()
    if UNRESOLVED.lower() in lowered:
        return UNRESOLVED
    if "europe" in lowered:
        return "Europe"
    if "global" in lowered:
        return PAN_REGIONAL
    return UNRESOLVED


# ---------------------------------------------------------------------------
# Technology category taxonomy (derived field - keyword rules on Primary Area)
# Rules are evaluated top-down; first match wins.
# ---------------------------------------------------------------------------
CATEGORY_RULES: list[tuple[str, str, tuple[str, ...]]] = [
    (
        "inference-providers",
        "World Model & Foundation Model Inference Providers",
        "Inference platforms, model APIs and hosting providers that serve "
        "world models and foundation models to developers.",
        ("inference", "model api", "model apis", "model hosting", "model hub",
         "gpu cloud", "model serving", "inference cloud", "serving"),
    ),
    (
        "core-world-models",
        "Core World Models & Spatial Intelligence",
        "Companies whose primary positioning is a general world model, spatial "
        "intelligence or interactive world simulation.",
        ("world model", "world models", "spatial intelligence", "spatial foundation",
         "interactive world", "world simulation", "spatial-temporal",
         "spatial / sensory", "physical-world", "physical world"),
    ),
    (
        "video-media",
        "Generative Video, VFX & Media Production",
        "Video generation, VFX, virtual production and media synthesis models "
        "conditioned on physical or world-consistent dynamics.",
        ("video", "media", "film", "creative content", "avatar", "vfx",
         "virtual production", "motion capture", "animation", "motion synthesis",
         "character animation", "footage"),
    ),
    (
        "3d-generation-assets",
        "3D Generation & Assets",
        "Generative 3D models, asset creation, reconstruction and scene capture "
        "(NeRF, Gaussian splatting, photogrammetry).",
        ("3d asset", "3d generation", "generative 3d", "3d model", "3d scene",
         "3d reconstruction", "nerf", "gaussian", "photogrammetry", "text-to-3d",
         "image-to-3d", "scan", "digital twin creation", "3d content", "3d world",
         "synthetic human", "synthetic data "),
    ),
    (
        "simulation-engines",
        "Simulation, Engines & Physics",
        "Simulation platforms, real-time engines, physics solvers and distributed "
        "compute for synthetic worlds.",
        ("simulation", "engine", "physics", "synthetic data", "distributed compute",
         "virtual world", "digital twin", "renderer"),
    ),
    (
        "robotics-embodied",
        "Robotics & Embodied AI",
        "Robot foundation models, humanoids, manipulation, drones and embodied "
        "learning grounded in world models.",
        ("robot", "humanoid", "manipulation", "drone", "embodied", "quadruped",
         "locomotion", "dexterous", "actuation"),
    ),
    (
        "autonomous-vehicles",
        "Autonomous Vehicles & Driving",
        "Autonomous driving, trucking and advanced driver assistance built on "
        "predictive world modelling.",
        ("driving", "trucking", "vehicle", "autonomous fleet", "mobility", "rideshare"),
    ),
    (
        "mapping-geospatial",
        "Mapping, Geospatial & Location",
        "Spatial mapping, geospatial data, HD maps, navigation and location "
        "intelligence.",
        ("mapping", "geospatial", "location", "navigation", "maps", "satellite",
         "gps", "street", "imagery"),
    ),
    (
        "gaming-interactive",
        "Gaming & Interactive Experiences",
        "Game engines, interactive entertainment and consumer creative tools "
        "using generative world technology.",
        ("game", "gaming", "entertainment", "interactive experience", "metaverse",
         "fan", "storytelling"),
    ),
    (
        "industrial-infrastructure",
        "Industrial, Energy & Infrastructure AI",
        "Vertical physical-AI applications for manufacturing, energy networks, "
        "construction, agriculture and critical infrastructure.",
        ("industrial", "manufacturing", "infrastructure", "energy", "grid", "utility",
         "telecom", "construction", "agriculture", "inspection", "warehouse",
         "logistics operations", "supply chain", "mining", "oil", "factory", "process"),
    ),
    (
        "defense-security",
        "Defense, Security & Aerospace",
        "Defense, national security and aerospace applications of simulation and "
        "autonomy.",
        ("defense", "defence", "military", "security", "aerospace", "spacecraft",
         "satellite ", "maritime", "underwater", "subsea", "aircraft", "aerial",
         "uav", "drone systems"),
    ),
    (
        "healthcare-bio",
        "Healthcare & Life Sciences",
        "Medical, biological and healthcare applications of spatial or predictive "
        "modelling.",
        ("health", "medical", "biolog", "surgical", "clinical", "cell", "protein"),
    ),
    (
        "commerce-enterprise",
        "Enterprise, Commerce & Product Tools",
        "Enterprise SaaS, e-commerce and productivity products applying "
        "generative visual AI.",
        ("commerce", "enterprise", "saas", "marketing", "design tool", "product "
         "photography", "interior", "architecture", "real estate", "advertising", "crm"),
    ),
]

FALLBACK_CATEGORY = (
    "other-cross-industry",
    "Other & Cross-Industry AI",
    "Companies whose recorded primary area does not match a taxonomy rule; "
    "review manually.",
)

# External resources worth keeping in the dashboard even though they are not
# rows of the workbook's Sources & Method sheet. Appended verbatim to
# research-sources.json on every regeneration.
SUPPLEMENTARY_SOURCES = [
    {
        "name": "World Models Knowledge Hub (world-models.io)",
        "contributes": (
            "Structured definitions, model records, research papers, benchmarks, "
            "a model leaderboard and a release timeline for AI world models "
            "across robotics, model-based RL, simulation and embodied AI."
        ),
        "url": "https://world-models.io/en",
        "interpretation": (
            "Research and model context rather than company or funding data; "
            "useful for cross-checking the technical claims behind companies' "
            "modelled systems."
        ),
    },
    {
        "name": "Hugging Face Spaces — world models",
        "contributes": (
            "Hosted interactive demos and community spaces for world and "
            "foundation models - a live catalog of deployed world-model "
            "experiments and research releases."
        ),
        "url": "https://huggingface.co/spaces?q=world+model",
        "interpretation": (
            "Utility catalog for discovering running world-model demos rather "
            "than a curated company dataset; useful for trying systems before "
            "reviewing the vendor."
        ),
    },
]

# Companies added by the editor that are not rows of the workbook. Each entry
# is a 24-cell row matching the Company Landscape column order, processed by
# exactly the same rules as workbook rows (classification, geography
# normalisation, category assignment). Only publicly documented facts are
# recorded; unknowns keep the workbook's explicit disclosure placeholders.
SUPPLEMENTARY_COMPANIES: list[list[str | None]] = [
    [
        "118",  # ID
        "IFM (Institute of Foundation Models)",  # Company
        "Abu Dhabi, United Arab Emirates",  # HQ / Geography
        "Frontier foundation models / open LLM research",  # Primary Area
        (  # What They Are Building
            "Open, independent development of frontier-class foundation models. "
            "Publishes open-weight releases (K2 Horizon family; Jais 3 "
            "Arabic-centric models 0.9B-375B; Jais ASR) and serves them through "
            "an OpenAI-compatible API and agent platform."
        ),
        (  # Potential Opportunity / Why It Matters
            "Open weights with published training code, data and benchmarks "
            "provide reproducible reference systems; relevant to the landscape "
            "as a large-scale public research lab rather than a world-model "
            "vendor."
        ),
        "https://ifm.ai/",  # Website
        "Adjacent",  # Relevance Tier
        (  # Verification / Status Notes
            "Added from an editor-provided resource (ifm.ai) on 2026-12-18. "
            "Research institute affiliated with MBZUAI per its own site and "
            "documentation; positioning is frontier foundation models generally, "
            "not world models specifically. Verify institutional details and "
            "release claims against primary sources."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Not publicly disclosed or not independently verified in the sources reviewed.",  # Founders
        "Not publicly confirmed",  # Founded
        "Not publicly disclosed or not independently verified in the sources reviewed.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        (  # Key Products / Models
            "K2 Horizon open-source model family; Jais 3 Arabic-centric model "
            "family (0.9B-375B); Jais ASR; IFM Agent; OpenAI-compatible IFM API."
        ),
        (  # Technical Approach
            "Open-weight model releases with published training code, data and "
            "benchmarks per the K2 Horizon release notes."
        ),
        None,  # Input Modalities (not documented)
        None,  # Output / Representation (not documented)
        "Enterprise AI deployment, Arabic-language AI, open-source AI community",  # Target Markets
        "https://github.com/ifm-ai",  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "Medium",  # Confidence
        None,  # Founding Year Notes
    ],
    [
        "119",  # ID
        "Google DeepMind",  # Company
        "London, United Kingdom",  # HQ / Geography
        "Interactive world models (Genie)",  # Primary Area
        (  # What They Are Building
            "Frontier AI research lab. The Genie line culminates in Genie 4, "
            "'a new generation of world simulation': real-time interactive "
            "worlds shaped live with natural language (landscapes, events, "
            "camera, characters, weather), realistic environment physics, "
            "directed cause-and-effect events and natively generated audio. "
            "Genie worlds are used to train agents like SIMA and explored "
            "for robotics simulation."
        ),
        (  # Potential Opportunity / Why It Matters
            "Ecosystem reference for frontier world-model research; sets the "
            "quality and scale benchmark the startup landscape competes "
            "against."
        ),
        "https://deepmind.google/",  # Website
        "Established / public / acquired",  # Relevance Tier
        (  # Verification / Status Notes
            "Added by editor as a major-company ecosystem entry (not part of "
            "the original workbook audit). Genie 4 details verified against "
            "DeepMind's official Genie model page (deepmind.google/models/"
            "genie/) on 2026-12-18; availability via Project Genie (Google "
            "AI Ultra) and the Gemini API / AI Studio."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Demis Hassabis (CEO), Shane Legg, Mustafa Suleyman; acquired by Google in 2014.",  # Founders
        "2010 (DeepMind; became Google DeepMind in 2023)",  # Founded
        "Subsidiary of Alphabet since 2014; no external funding rounds post-acquisition.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        (  # Key Products / Models
            "Genie 4 world model (via Project Genie and Gemini API); Genie "
            "1-3 lineage; SIMA agents trained in Genie worlds; Gemini and "
            "Veo model families."
        ),
        (  # Technical Approach
            "Real-time interactive video world generation anchored by Gemini "
            "models - Gemini Omni grounds simulations in real-world "
            "appearance and behavior while Gemini reasoning maintains "
            "simulation coherence; natively generated audio; SynthID "
            "watermarking on all generated content."
        ),
        "Text prompts and reference images",  # Input Modalities
        "Interactive, explorable simulated worlds with native audio (~1 minute of continuous interaction currently)",  # Output / Representation
        "Filmmaking, interactive learning, spatial design, agent training (SIMA), frontier robotics research",  # Target Markets
        "https://github.com/google-deepmind",  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "High",  # Confidence
        None,  # Founding Year Notes
    ],
    [
        "120",  # ID
        "Meta (FAIR)",  # Company
        "Menlo Park, United States",  # HQ / Geography
        "World models (V-JEPA) / physical-world understanding",  # Primary Area
        (  # What They Are Building
            "V-JEPA 2 world models that learn predictive representations of "
            "the physical world from video, with action-conditioned variants "
            "for robot planning; part of Yann LeCun's world-model research "
            "agenda at FAIR."
        ),
        (  # Potential Opportunity / Why It Matters
            "Open research releases make LeCun's joint-embedding world-model "
            "program the main public alternative to generative pixel world "
            "models."
        ),
        "https://ai.meta.com/",  # Website
        "Established / public / acquired",  # Relevance Tier
        (  # Verification / Status Notes
            "Added by editor as a major-company ecosystem entry (not part of "
            "the original workbook audit). World-model positioning per Meta "
            "AI's public V-JEPA communications; verify current research scope "
            "against primary sources."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Mark Zuckerberg (Meta founder); FAIR led by Yann LeCun.",  # Founders
        "2004 (Meta); FAIR research lab founded 2013",  # Founded
        "Public company (NASDAQ: META); research funded internally.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        "V-JEPA 2 and V-JEPA 2-AC world models; open research releases.",  # Key Products
        "Self-supervised video prediction (joint-embedding predictive architectures).",  # Technical Approach
        None,  # Input Modalities (not documented)
        None,  # Output / Representation (not documented)
        "Research, robotics planning, AI tooling",  # Target Markets
        "https://github.com/facebookresearch",  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "Medium",  # Confidence
        None,  # Founding Year Notes
    ],
    [
        "121",  # ID
        "Microsoft Research (WHAM)",  # Company
        "Redmond, United States",  # HQ / Geography
        "World and human action models (WHAM)",  # Primary Area
        (  # What They Are Building
            "WHAM (World and Human Action Model) generates playable gameplay "
            "with controllable actions, researching world models for training "
            "data generation and interactive experimentation."
        ),
        (  # Potential Opportunity / Why It Matters
            "Corporate research benchmark for action-conditioned world models "
            "trained on gameplay; relevant to gaming-adjacent world "
            "simulation."
        ),
        "https://www.microsoft.com/en-us/research/",  # Website
        "Established / public / acquired",  # Relevance Tier
        (  # Verification / Status Notes
            "Added by editor as a major-company ecosystem entry (not part of "
            "the original workbook audit). World-model positioning per "
            "Microsoft Research's public WHAM publication; verify current "
            "scope against primary sources."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Not publicly disclosed or not independently verified in the sources reviewed.",  # Founders
        "1975 (Microsoft); WHAM published by Microsoft Research",  # Founded
        "Public company (NASDAQ: MSFT); research funded internally.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        "WHAM (World and Human Action Model); Azure AI research infrastructure.",  # Key Products
        "Large-scale video-action transformer trained on gameplay data (Bleeding Edge).",  # Technical Approach
        None,  # Input Modalities (not documented)
        None,  # Output / Representation (not documented)
        "Research, gaming, AI tooling",  # Target Markets
        None,  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "Medium",  # Confidence
        None,  # Founding Year Notes
    ],
    [
        "122",  # ID
        "OpenAI (Sora)",  # Company
        "San Francisco, United States",  # HQ / Geography
        "Generative video world simulators (Sora)",  # Primary Area
        (  # What They Are Building
            "Sora video generation, presented in OpenAI's technical report as "
            "a step toward video generation models serving as general-purpose "
            "world simulators."
        ),
        (  # Potential Opportunity / Why It Matters
            "The most widely cited 'video models as world simulators' "
            "positioning; a scale benchmark for generative world simulation "
            "efforts across the landscape."
        ),
        "https://openai.com/",  # Website
        "Established / public / acquired",  # Relevance Tier
        (  # Verification / Status Notes
            "Added by editor as a major-company ecosystem entry (not part of "
            "the original workbook audit). World-simulator positioning per "
            "OpenAI's Sora technical report; verify current product scope "
            "against primary sources."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Sam Altman (CEO) and founding team.",  # Founders
        "2015",  # Founded
        "Large private funding rounds widely reported (including a Microsoft partnership); verify latest figures.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        "Sora video generation; GPT model family; ChatGPT.",  # Key Products
        "Large-scale video diffusion framed as video generation models as world simulators (Sora technical report).",  # Technical Approach
        None,  # Input Modalities (not documented)
        None,  # Output / Representation (not documented)
        "Research, media and creative tooling, enterprise AI",  # Target Markets
        "https://github.com/openai",  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "Medium",  # Confidence
        None,  # Founding Year Notes
    ],
    [
        "123",  # ID
        "Fal.ai",  # Company
        "San Francisco, United States",  # HQ / Geography
        "Generative model inference cloud",  # Primary Area
        (  # What They Are Building
            "Real-time inference platform for generative media models - a "
            "unified API serving video, image and world-generation models "
            "(hosts major open and licensed video models) with fast "
            "GPU-backed autoscaling."
        ),
        (  # Potential Opportunity / Why It Matters
            "Deployment layer the world-model landscape depends on: how "
            "quickly new video/world models reach developers at production "
            "latency."
        ),
        "https://fal.ai/",  # Website
        "Adjacent",  # Relevance Tier
        (  # Verification / Status Notes
            "Added by editor as an inference-provider ecosystem entry (not "
            "part of the original workbook audit). Verify hosted model "
            "catalog and pricing against primary sources."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Not publicly disclosed or not independently verified in the sources reviewed.",  # Founders
        "2021",  # Founded
        "Venture-backed; multiple rounds widely reported - verify latest figures.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        "Fal platform APIs; hosted generative video and image model catalog.",  # Key Products
        "Optimized GPU serving of third-party generative models with a unified REST API.",  # Technical Approach
        None,  # Input Modalities (not documented)
        None,  # Output / Representation (not documented)
        "Developer platforms, creative tooling, media applications",  # Target Markets
        "https://github.com/fal-ai",  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "Medium",  # Confidence
        None,  # Founding Year Notes
    ],
    [
        "124",  # ID
        "Together AI",  # Company
        "San Francisco, United States",  # HQ / Geography
        "Open foundation model inference cloud",  # Primary Area
        (  # What They Are Building
            "Cloud platform for fast inference, fine-tuning and hosting of "
            "open-source foundation models, with contributions to open "
            "inference software (vLLM)."
        ),
        (  # Potential Opportunity / Why It Matters
            "Key open-model serving route: determines how cheaply and quickly "
            "open world/foundation models can run in production."
        ),
        "https://www.together.ai/",  # Website
        "Adjacent",  # Relevance Tier
        (  # Verification / Status Notes
            "Added by editor as an inference-provider ecosystem entry (not "
            "part of the original workbook audit). Verify model catalog and "
            "pricing against primary sources."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Not publicly disclosed or not independently verified in the sources reviewed.",  # Founders
        "2022",  # Founded
        "Venture-backed; multiple rounds widely reported - verify latest figures.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        "Together AI cloud (inference, fine-tuning, dedicated endpoints); open-source inference contributions.",  # Key Products
        "Optimized inference stacks (including vLLM contributions) for open foundation models.",  # Technical Approach
        None,  # Input Modalities (not documented)
        None,  # Output / Representation (not documented)
        "Developer platforms, enterprise AI",  # Target Markets
        "https://github.com/togethercomputer",  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "Medium",  # Confidence
        None,  # Founding Year Notes
    ],
    [
        "125",  # ID
        "Fireworks AI",  # Company
        "Redwood City, United States",  # HQ / Geography
        "Production inference for foundation models",  # Primary Area
        (  # What They Are Building
            "Production-grade inference platform for running and fine-tuning "
            "foundation models, positioning itself as the fastest serving "
            "layer for open and custom models."
        ),
        (  # Potential Opportunity / Why It Matters
            "Serving-infrastructure alternative for teams deploying "
            "world/foundation models at production scale."
        ),
        "https://fireworks.ai/",  # Website
        "Adjacent",  # Relevance Tier
        (  # Verification / Status Notes
            "Added by editor as an inference-provider ecosystem entry (not "
            "part of the original workbook audit). Verify model catalog and "
            "pricing against primary sources."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Not publicly disclosed or not independently verified in the sources reviewed.",  # Founders
        "2022",  # Founded
        "Venture-backed; multiple rounds widely reported - verify latest figures.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        "Fireworks serving platform; hosted foundation model APIs.",  # Key Products
        "Optimized multi-tenant model serving with fine-tuning support.",  # Technical Approach
        None,  # Input Modalities (not documented)
        None,  # Output / Representation (not documented)
        "Developer platforms, enterprise AI",  # Target Markets
        None,  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "Medium",  # Confidence
        None,  # Founding Year Notes
    ],
    [
        "126",  # ID
        "Replicate",  # Company
        "San Francisco, United States",  # HQ / Geography
        "Model API hosting (video, image, 3D generation)",  # Primary Area
        (  # What They Are Building
            "API platform where open-source models - including video, image "
            "and 3D generation models - are packaged, versioned and served "
            "with pay-per-use scaling."
        ),
        (  # Potential Opportunity / Why It Matters
            "Broadest long-tail catalog of community generative models; a "
            "common path for new world/3D/video models to reach developers."
        ),
        "https://replicate.com/",  # Website
        "Adjacent",  # Relevance Tier
        (  # Verification / Status Notes
            "Added by editor as an inference-provider ecosystem entry (not "
            "part of the original workbook audit). Verify catalog and pricing "
            "against primary sources."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Not publicly disclosed or not independently verified in the sources reviewed.",  # Founders
        "2019",  # Founded
        "Venture-backed; rounds widely reported - verify latest figures.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        "Replicate model hosting and APIs; Cog open-source model packaging tool.",  # Key Products
        "Containerized model packaging (Cog) with autoscaling GPU serving.",  # Technical Approach
        None,  # Input Modalities (not documented)
        None,  # Output / Representation (not documented)
        "Developer platforms, creative tooling",  # Target Markets
        "https://github.com/replicate",  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "Medium",  # Confidence
        None,  # Founding Year Notes
    ],
    [
        "127",  # ID
        "Baseten",  # Company
        "San Francisco, United States",  # HQ / Geography
        "Model inference infrastructure",  # Primary Area
        (  # What They Are Building
            "Inference infrastructure for deploying and scaling production "
            "foundation models, including frontier and open models, with "
            "low-latency GPU orchestration."
        ),
        (  # Potential Opportunity / Why It Matters
            "Production-deployment layer for AI model serving; part of the "
            "infrastructure base world-model products rely on."
        ),
        "https://www.baseten.co/",  # Website
        "Adjacent",  # Relevance Tier
        (  # Verification / Status Notes
            "Added by editor as an inference-provider ecosystem entry (not "
            "part of the original workbook audit). Verify platform scope "
            "against primary sources."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Not publicly disclosed or not independently verified in the sources reviewed.",  # Founders
        "2019",  # Founded
        "Venture-backed; rounds widely reported - verify latest figures.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        "Baseten model serving platform; TensorRT-LLM and custom runtime support.",  # Key Products
        "GPU orchestration with model-optimized runtimes for low-latency serving.",  # Technical Approach
        None,  # Input Modalities (not documented)
        None,  # Output / Representation (not documented)
        "Developer platforms, enterprise AI",  # Target Markets
        None,  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "Medium",  # Confidence
        None,  # Founding Year Notes
    ],
    [
        "128",  # ID
        "Hugging Face",  # Company
        "New York, United States",  # HQ / Geography
        "Open model hub for foundation and world models",  # Primary Area
        (  # What They Are Building
            "Central open repository hosting foundation and world models "
            "(including V-JEPA-style predictive models), datasets and "
            "inference endpoints for the AI ecosystem."
        ),
        (  # Potential Opportunity / Why It Matters
            "Distribution channel for open world/foundation models; where new "
            "research weights reach developers first."
        ),
        "https://huggingface.co/",  # Website
        "Adjacent",  # Relevance Tier
        (  # Verification / Status Notes
            "Added by editor as a model-hub ecosystem entry (not part of the "
            "original workbook audit). Verify hub scope against primary "
            "sources."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Clément Delangue (CEO) and founding team.",  # Founders
        "2016",  # Founded
        "Venture-backed; multiple large rounds widely reported - verify latest figures.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        "Hugging Face Hub (models, datasets, spaces); Inference Endpoints; Transformers libraries.",  # Key Products
        "Open collaboration platform for model hosting, versioning and inference.",  # Technical Approach
        None,  # Input Modalities (not documented)
        None,  # Output / Representation (not documented)
        "Developer platforms, open-source AI ecosystem",  # Target Markets
        "https://github.com/huggingface",  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "Medium",  # Confidence
        None,  # Founding Year Notes
    ],
    [
        "129",  # ID
        "Reactor",  # Company
        "Unverified",  # HQ / Geography (not disclosed on company website)
        "Real-time world model inference infrastructure",  # Primary Area
        (  # What They Are Building
            "Real-time APIs and a globally distributed GPU network for "
            "streaming world models in production: sub-50ms network latency, "
            "dedicated per-client GPU isolation, 99.99% uptime SLA and scale "
            "to 10,000 concurrent sessions, accessible through the Reactor "
            "SDK."
        ),
        (  # Potential Opportunity / Why It Matters
            "The deployment layer for real-time world models - determines "
            "whether interactive world models can run globally at production "
            "latency. Overworld's Waypoint 1.5 real-time world model runs on "
            "Reactor."
        ),
        "https://www.reactor.inc/",  # Website
        "Adjacent",  # Relevance Tier
        (  # Verification / Status Notes
            "Added by editor from a user-provided resource (reactor.io) on "
            "2026-12-18; reactor.io did not resolve and the company's live "
            "site is reactor.inc. Real-time world model infrastructure "
            "positioning per the company website, which references "
            "Overworld's Waypoint 1.5 as a customer. HQ not disclosed on the "
            "site - verify company details against primary sources."
        ),
        "Official LinkedIn company URL not verified",  # Company LinkedIn
        "Not publicly disclosed or not independently verified in the sources reviewed.",  # Founders
        "Not publicly confirmed",  # Founded
        "Not publicly disclosed or not independently verified in the sources reviewed.",  # Funding
        "No reliable public valuation located in the sources reviewed.",  # Latest Valuation
        "Reactor SDK; real-time world model APIs; globally distributed GPU network.",  # Key Products
        "Proprietary low-latency networking layer with dedicated per-client GPU isolation for real-time world model streaming.",  # Technical Approach
        None,  # Input Modalities (not documented)
        None,  # Output / Representation (not documented)
        "Developer platforms, interactive media, robotics, real-time applications",  # Target Markets
        None,  # Research / GitHub
        None,  # Hiring / Careers
        "2026-12-18",  # Last Verified
        "Medium",  # Confidence
        None,  # Founding Year Notes
    ],
]


def assign_category(primary_area: str, building: str) -> str:
    text = f"{primary_area} {building}".lower()
    for cat_id, _name, _desc, keywords in CATEGORY_RULES:
        if any(k in text for k in keywords):
            return cat_id
    return FALLBACK_CATEGORY[0]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def clean(value) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def clean_url(value) -> str | None:
    text = clean(value)
    if text and text.lower().startswith(("http://", "https://")):
        return text
    return None


def is_placeholder(text: str | None) -> bool:
    """True when a cell holds a disclosure/verification note rather than data."""
    if text is None:
        return True
    lowered = text.strip().lower()
    return (
        lowered.startswith("not publicly")
        or lowered.startswith("no reliable")
        or lowered.startswith("no named")
        or lowered.startswith("not sufficiently")
        or lowered.startswith("not independently")
        or lowered.startswith("official linkedin url not verified")
        or lowered.startswith("search ")
        or lowered == "unverified"
        or lowered.startswith("no public")
        or lowered.startswith("unknown")
    )


def base_tier(relevance_tier: str) -> str:
    head = relevance_tier.split("/")[0].strip().lower()
    if head.startswith("core"):
        return "Core"
    if head.startswith("adjacent"):
        return "Adjacent"
    if head.startswith("unverified"):
        return "Unverified"
    if "public" in head or "acquired" in head or "established" in head:
        return "Established / Public / Acquired"
    return relevance_tier.strip()


def parse_founded_year(founded_raw: str | None) -> int | None:
    if not founded_raw:
        return None
    match = YEAR_RE.search(founded_raw)
    return int(match.group(0)) if match else None


def shifted_row(values: list) -> bool:
    """Detect the eight misaligned rows (see module docstring)."""
    last_verified = clean(values[COLS["last_verified"]])
    confidence = clean(values[COLS["confidence"]])
    return bool(
        last_verified
        and TIER_RE.match(last_verified)
        and confidence
        and (confidence.startswith(("High", "Medium", "Low")))
        and DATE_RE.match(clean(values[COLS["target_markets"]]) or "")
    )


# Post-import corrections for workbook records (keyed by company ID). Field
# overrides replace the imported value; the "_note" text is appended to the
# record's verification_notes so the original workbook content and the reason
# for the correction both stay visible. The workbook file itself is never
# modified.
RECORD_CORRECTIONS: dict[int, dict] = {
    128: {
        "research_github": "https://huggingface.co/spaces?q=world+model",
        "_note": (
            "Editor addition 2026-12-18: research link points to the Hugging "
            "Face Spaces catalog filtered to world models (huggingface.co/"
            "spaces?q=world+model); the organisation's code remains on "
            "github.com/huggingface."
        ),
    },
    109: {
        "website": "https://arborum.ai/",
        "linkedin_url": "https://www.linkedin.com/company/arborumlabs/",
        "_note": (
            "Editor correction 2026-12-18: live website is arborum.ai "
            "(workbook listed arborumlabs.com); LinkedIn company page verified "
            "from the site footer. Site confirms energy-grid focus with "
            "generation/load forecasting and scheduling, BESS charging "
            "optimisation, a market price dashboard, and planned extension to "
            "telecom and other networks."
        ),
    },

    63: {
        "hq_geography": "La Jolla, California, USA",
        "_note": (
            "HQ correction 2026-12-18: La Jolla, California, USA per "
            "editor-provided verification."
        ),
    },
    16: {
        "hq_geography": "San Francisco, CA, USA",
        "_note": (
            "HQ correction 2026-12-18: San Francisco, California, USA per "
            "editor-provided verification."
        ),
    },
    20: {
        "hq_geography": "Ottawa, Ontario, Canada",
        "_note": (
            "HQ correction 2026-12-18: Ottawa, Ontario, Canada per "
            "editor-provided verification."
        ),
    },
    129: {
        "hq_geography": "San Francisco, CA, USA",
        "_note": (
            "HQ correction 2026-12-18: San Francisco, California, USA per "
            "editor-provided verification (HQ was previously undisclosed on "
            "the company website)."
        ),
    },
    66: {
        "hq_geography": "Los Angeles, CA, USA; Tenerife, Spain",
        "_note": (
            "HQ correction 2026-12-18: dual location per editor-provided "
            "verification - Los Angeles, California (LinkedIn-listed HQ) and "
            "Tenerife, Spain (legal entity address)."
        ),
    },
    37: {
        "website": "https://www.causallabs.ai/",
        "_note": (
            "Website check 2026-12-18: causallabs.io no longer resolves; the "
            "company's live site is causallabs.ai (physics foundation model / "
            "Large Physics Model positioning confirmed on the new site)."
        ),
    },
    115: {
        "_note": (
            "Website check 2026-12-18: site is live and now brands the company "
            "as 'Ati Robotics' (previously Ati Motors); description of agentic "
            "material orchestration for factories matches the record."
        ),
    },
    69: {
        "_note": (
            "Website check 2026-12-18: site is live and now presented under the "
            "parent brand 'Niantic Spatial, Inc.' following the Niantic "
            "spatial-intelligence spin-off; the 3D scanning/mobile mapping "
            "product focus is unchanged."
        ),
    },
    23: {
        "_note": (
            "Website check 2026-12-18: csm.ai no longer resolves (domain dead). "
            "Third-party sources report Common Sense Machines was acquired by "
            "Alphabet with roughly a dozen engineers moving to Google DeepMind "
            "(deal reportedly closed January 2026) - verify against primary "
            "sources before relying on this record."
        ),
    },
    39: {
        "_note": (
            "Website check 2026-12-18: datagen.tech is unreachable (TLS "
            "handshake failure). Wikipedia and Calcalist report the company "
            "laid off nearly all staff and decided to close - verify current "
            "operating status."
        ),
    },
    106: {
        "_note": (
            "Website check 2026-12-18: atoms.ai is a parked domain listed for "
            "sale (Spaceship.com landing page) - the company's operating "
            "status is uncertain and the record should be treated as unverified."
        ),
    },
    19: {
        "hq_geography": "Tallinn, Estonia",
        "_note": (
            "HQ correction 2026-12-18: Tallinn, Estonia per editor-provided "
            "verification. Website check the same day: alpha3d.io returned "
            "HTTP 530 (Cloudflare origin error) - site temporarily "
            "unreachable; verify manually before relying on the link."
        ),
    },
    40: {
        "_note": (
            "Website check 2026-12-18: synthesis.ai refused connections during "
            "verification; the company remains active per its LinkedIn profile."
        ),
    },
    108: {
        "_note": (
            "Website check 2026-12-18: auraml.com failed TLS handshake during "
            "verification; the company remains active per its LinkedIn, GitHub "
            "and Medium presence (AuraSIM generative simulation)."
        ),
    },
    103: {
        "_note": (
            "Website check 2026-12-18: mindrobotics.ai did not resolve from the "
            "verification network. The company itself is highly active - a "
            "Rivian spin-out that announced a $500M Series A (Accel and "
            "a16z) in March 2026 per TechCrunch and BusinessWire."
        ),
    },
    45: {
        "_note": (
            "Website check 2026-12-18: minimaxi.com timed out from the "
            "verification network (likely geo-restriction of the Chinese CDN); "
            "verify manually from another network."
        ),
    },
    10: {
        "_note": (
            "Website check 2026-12-18: manifoldai.cn TLS handshake timed out "
            "from the verification network (China-hosted site); verify manually "
            "from another network."
        ),
    },
    81: {
        "_note": (
            "Website check 2026-12-18: cocos.com presented a broken TLS "
            "certificate chain from the verification network (likely CDN or "
            "geo-routing behaviour); verify manually from another network."
        ),
    },
}


def apply_corrections(companies: list[dict]) -> None:
    for company in companies:
        correction = RECORD_CORRECTIONS.get(company["id"])
        if not correction:
            continue
        note = correction.get("_note")
        for key, value in correction.items():
            if key == "_note":
                continue
            company[key] = value
        if "hq_geography" in correction:
            hq = company["hq_geography"] or UNRESOLVED
            company["countries"] = normalise_countries(hq)
            company["region"] = resolve_region(company["countries"], hq)
        if note:
            existing = company.get("verification_notes")
            company["verification_notes"] = (
                f"{existing} — {note}" if existing else note
            )


# ---------------------------------------------------------------------------
# World-model focus review
#
# Every record is reviewed for whether the company is actually a world-model
# company (builds world models, world/s physics simulation or spatial
# foundation models as its positioning) versus an adjacent functional player
# (3D assets, AV stack, robotics hardware, engines, data infra...).
#
# Rules:
#   - Workbook "Core" tier -> world-model company by the workbook's own
#     definition ("primary positioning is world models, spatial foundation
#     models or interactive world simulation").
#   - Everything else -> not a world-model company unless a curated verdict
#     below says otherwise; verdicts cite the recorded text or verified public
#     positioning.
#   - Non-world-model companies never sit in the "core-world-models" category;
#     they keep their functional category (or move to the cross-industry
#     bucket when nothing functional fits).
# ---------------------------------------------------------------------------
WORLD_MODEL_REVIEW: dict[int, dict] = {
    12: {
        "world_model": True,
        "category": "core-world-models",
        "reason": (
            "Recorded positioning is physics-based modeling of complex "
            "industrial and physical systems - a physical world-model approach. "
            "Tier is Unverified: verify the company before relying on it."
        ),
    },
    30: {
        "world_model": False,
        "category": "other-cross-industry",
        "reason": (
            "Sensory/spatial understanding AI (recorded: 'AI for physical-world "
            "and sensory understanding') - a perception platform, not a "
            "world-model or world-simulation builder."
        ),
    },
    35: {
        "world_model": False,
        "category": "autonomous-vehicles",
        "reason": (
            "Primary positioning is autonomous trucking; 'Waabi World' is a "
            "simulation component of that AV stack, not a standalone world-"
            "model product."
        ),
    },
    37: {
        "world_model": True,
        "category": "core-world-models",
        "reason": (
            "Building a physics foundation model that learns world dynamics "
            "through physics and weather (Large Physics Model positioning) - "
            "physical world-dynamics modeling. Tier is Unverified."
        ),
    },
    38: {
        "world_model": False,
        "category": "other-cross-industry",
        "reason": (
            "Sensor and time-series understanding of physical environments - "
            "multimodal perception intelligence, not a world-model or "
            "simulation builder."
        ),
    },
    73: {
        "world_model": True,
        "category": "core-world-models",
        "reason": (
            "Record targets the Cosmos world foundation models and Omniverse "
            "simulation platform for physical AI - explicit world-model and "
            "world-simulation technology."
        ),
    },
    110: {
        "world_model": False,
        "category": "other-cross-industry",
        "reason": (
            "Multi-camera/multi-sensor detection, tracking and temporal event "
            "search (recorded platform description) - a computer-vision "
            "surveillance stack, not a world-model builder."
        ),
    },
    82: {"world_model": False, "category": "autonomous-vehicles",
         "reason": "Recorded positioning is autonomous driving - AV stack, not a world-model builder."},
    83: {"world_model": False, "category": "autonomous-vehicles",
         "reason": "Recorded positioning is autonomous trucking - AV stack, not a world-model builder."},
    84: {"world_model": False, "category": "autonomous-vehicles",
         "reason": "Recorded positioning is autonomous driving - AV stack, not a world-model builder."},
    86: {"world_model": False, "category": "autonomous-vehicles",
         "reason": "Recorded positioning is autonomous robotaxis - AV stack, not a world-model builder."},
    87: {"world_model": False, "category": "autonomous-vehicles",
         "reason": "Recorded positioning is autonomous mobility - AV stack, not a world-model builder."},
    88: {"world_model": False, "category": "autonomous-vehicles",
         "reason": "Recorded positioning is autonomous driving - AV stack, not a world-model builder."},
    118: {
        "world_model": False,
        "category": "other-cross-industry",
        "reason": (
            "Open frontier-model research institute (open-weight LLM "
            "releases such as K2 Horizon and Jais 3) - general AI research "
            "rather than world-model or world-simulation work; kept out of "
            "the technology taxonomy as a cross-industry research entry."
        ),
    },
    119: {
        "world_model": True,
        "category": "core-world-models",
        "reason": (
            "Genie 4 interactive world model ('a new generation of world "
            "simulation') with explicit world-model positioning - real-time "
            "prompt-shaped worlds, environment physics, directed events and "
            "native audio, per DeepMind's official Genie page."
        ),
    },
    120: {
        "world_model": True,
        "category": "core-world-models",
        "reason": (
            "V-JEPA 2 world models learning predictive representations of the "
            "physical world - the flagship joint-embedding world-model program."
        ),
    },
    121: {
        "world_model": True,
        "category": "core-world-models",
        "reason": (
            "WHAM is explicitly a World and Human Action Model - an "
            "action-conditioned world model for gameplay and training data."
        ),
    },
    122: {
        "world_model": True,
        "category": "core-world-models",
        "reason": (
            "Sora was presented by OpenAI as video generation models serving "
            "as general-purpose world simulators."
        ),
    },
    129: {
        "world_model": False,
        "category": "inference-providers",
        "reason": (
            "Infrastructure provider serving world models in production "
            "(streaming Overworld's Waypoint 1.5 globally) - enables "
            "real-time world-model deployment rather than building world "
            "models itself."
        ),
    },
}

CORE_TIER_REASON = (
    "Workbook Core tier - primary positioning is world models, spatial "
    "foundation models or interactive world simulation."
)


def apply_world_model_review(companies: list[dict]) -> None:
    for company in companies:
        review = WORLD_MODEL_REVIEW.get(company["id"])
        if review:
            company["world_model_focus"] = review["world_model"]
            company["world_model_note"] = review["reason"]
            if review.get("category"):
                company["technology_category"] = review["category"]
        elif company["base_tier"] == "Core":
            company["world_model_focus"] = True
            company["world_model_note"] = CORE_TIER_REASON
            company["technology_category"] = "core-world-models"
        else:
            company["world_model_focus"] = False
            company["world_model_note"] = (
                "Recorded positioning is '%s' - functional %s provider, no "
                "world-model positioning in the recorded text."
                % (company["primary_area"] or "not recorded", company["technology_category"].replace("-", " "))
            )


# ---------------------------------------------------------------------------
# Importers
# ---------------------------------------------------------------------------
def process_row(values: list) -> dict:
    """Turn one 24-cell row (workbook or supplementary) into a company record."""
    v = {key: clean(values[idx]) for key, idx in COLS.items()}

    hq = clean_hq(v["hq_geography"]) if v["hq_geography"] else UNRESOLVED
    countries = normalise_countries(hq)
    region = resolve_region(countries, hq)
    founded_raw = v["founded_raw"]

    record: dict = {
        "id": int(str(v["id"]).strip()),
        "company": v["company"],
        "hq_geography": hq,
        "countries": countries,
        "region": region,
        "primary_area": v["primary_area"],
        "what_they_are_building": v["what_they_are_building"],
        "potential_opportunity": v["potential_opportunity"],
        "website": clean_url(v["website"]),
        "relevance_tier": v["relevance_tier"],
        "base_tier": base_tier(v["relevance_tier"] or ""),
        "verification_notes": v["verification_notes"],
        "linkedin_url": clean_url(v["linkedin_raw"]),
        "founders": None if is_placeholder(v["founders"]) else v["founders"],
        "founded_raw": founded_raw,
        "founded_year": parse_founded_year(founded_raw),
        "funding_investors": None if is_placeholder(v["funding_investors"]) else v["funding_investors"],
        "latest_valuation": None if is_placeholder(v["latest_valuation"]) else v["latest_valuation"],
        "key_products": None if is_placeholder(v["key_products"]) else v["key_products"],
        "technical_approach": None if is_placeholder(v["technical_approach"]) else v["technical_approach"],
        "input_modalities": None if is_placeholder(v["input_modalities"]) else v["input_modalities"],
        "output_representation": None if is_placeholder(v["output_representation"]) else v["output_representation"],
        "target_markets": None if is_placeholder(v["target_markets"]) else v["target_markets"],
        "research_github": clean_url(v["research_github"]),
        "hiring_careers": clean_url(v["hiring_careers"]),
        "last_verified": v["last_verified"],
        "confidence": v["confidence"],
        "confidence_note": None,
        "founding_year_notes": v["founding_year_notes"],
    }

    if shifted_row(values):
        # Repair the one-cell left shift: col 17 holds Target Markets,
        # col 18 holds Last Verified, col 21 holds the confidence tier and
        # col 22 a combined tier + note string. Output / Representation is
        # not recorded for these rows.
        record["output_representation"] = None
        record["target_markets"] = None if is_placeholder(clean(values[17])) else clean(values[17])
        record["last_verified"] = clean(values[18])
        record["confidence"] = TIER_RE.match(clean(values[21]) or "").group(1)  # type: ignore[union-attr]
        record["confidence_note"] = clean(values[22])
        record["founded_year"] = parse_founded_year(founded_raw)
    elif not TIER_RE.match(record["confidence"] or ""):
        record["confidence_note"] = record["confidence"]
        head = (record["confidence"] or "").split(" ")[0].strip(".")
        record["confidence"] = head if head in {"High", "Medium", "Low"} else "Unverified"

    record["technology_category"] = assign_category(
        record["primary_area"] or "", record["what_they_are_building"] or ""
    )
    return record


def import_companies(ws) -> list[dict]:
    companies: list[dict] = []
    for values in ws.iter_rows(min_row=2, values_only=True):
        if clean(values[COLS["id"]]) is None and clean(values[COLS["company"]]) is None:
            continue
        companies.append(process_row(list(values)))
    return companies


def build_technology_categories(companies: list[dict]) -> dict:
    by_cat: "OrderedDict[str, list[dict]]" = OrderedDict()
    for company in companies:
        by_cat.setdefault(company["technology_category"], []).append(company)

    rules = {cid: (name, desc) for cid, name, desc, _kw in CATEGORY_RULES}
    rules[FALLBACK_CATEGORY[0]] = (FALLBACK_CATEGORY[1], FALLBACK_CATEGORY[2])

    categories = []
    for cat_id, members in sorted(by_cat.items(), key=lambda kv: (-len(kv[1]), kv[0])):
        name, desc = rules.get(cat_id, (cat_id, ""))
        tier_counts = Counter(m["base_tier"] for m in members)
        categories.append({
            "id": cat_id,
            "name": name,
            "description": desc,
            "company_count": len(members),
            "company_ids": [m["id"] for m in members],
            "tier_counts": dict(sorted(tier_counts.items())),
            "world_model_company_count": sum(1 for m in members if m["world_model_focus"]),
        })

    world_model_ids = [c["id"] for c in companies if c["world_model_focus"]]

    primary_areas = []
    area_counts = Counter(c["primary_area"] or "Not recorded" for c in companies)
    area_to_cat: dict[str, Counter] = {}
    for c in companies:
        area_to_cat.setdefault(c["primary_area"] or "Not recorded", Counter())[c["technology_category"]] += 1
    for area, count in sorted(area_counts.items(), key=lambda kv: (-kv[1], kv[0])):
        cats = area_to_cat[area]
        primary_areas.append({
            "area": area,
            "company_count": count,
            "category_id": cats.most_common(1)[0][0],
        })

    return {
        "taxonomy_note": (
            "Categories are assigned by deterministic keyword rules over each "
            "company's original 'Primary Area' and 'What They Are Building' "
            "text, then reviewed: companies without world-model positioning "
            "never sit in the core-world-models category. The original primary "
            "area is always preserved on the company record, and every record "
            "carries a world_model_focus flag with its reasoning."
        ),
        "world_model_company_count": len(world_model_ids),
        "world_model_company_ids": world_model_ids,
        "categories": categories,
        "primary_areas": primary_areas,
    }


def build_geography(companies: list[dict]) -> dict:
    by_country: dict[str, list[dict]] = {}
    unresolved: dict[str, list[dict]] = {}
    for c in companies:
        if c["countries"]:
            for country in c["countries"]:
                by_country.setdefault(country, []).append(c)
        else:
            unresolved.setdefault(c["hq_geography"], []).append(c)

    countries = [
        {
            "country": country,
            "company_count": len(members),
            "company_ids": [m["id"] for m in members],
            "tier_counts": dict(sorted(Counter(m["base_tier"] for m in members).items())),
        }
        for country, members in sorted(by_country.items(), key=lambda kv: (-len(kv[1]), kv[0]))
    ]

    region_groups: dict[str, set[str]] = {}
    region_counts: Counter = Counter()
    for c in companies:
        region_counts[c["region"]] += 1
        region_groups.setdefault(c["region"], set()).update(c["countries"])

    regions = [
        {
            "region": region,
            "company_count": region_counts[region],
            "countries": sorted(region_groups[region]),
        }
        for region, _ in sorted(region_counts.items(), key=lambda kv: (-kv[1], kv[0]))
    ]

    unmatched = [
        {"hq_geography": hq, "company_count": len(members), "company_ids": [m["id"] for m in members]}
        for hq, members in sorted(unresolved.items(), key=lambda kv: (-len(kv[1]), kv[0]))
    ]

    return {
        "note": (
            "Countries and regions are normalised from the original "
            "'HQ / Geography' text by rule. The raw string is preserved on "
            "every company record."
        ),
        "countries": countries,
        "regions": regions,
        "unresolved_hq": unmatched,
    }


def build_research_sources(wb) -> dict:
    # Read Me sheet -> relevance tier definitions
    tiers = []
    readme = wb["Read Me"]
    for row in readme.iter_rows(min_row=2, values_only=True):
        tier, definition = clean(row[0]), clean(row[1])
        if tier and definition:
            tiers.append({"tier": tier, "definition": definition})

    # Sources & Method sheet -> external sources + methodology notes
    sources, notes = [], []
    method = wb["Sources & Method"]
    for row in method.iter_rows(min_row=2, values_only=True):
        label = clean(row[0])
        if not label:
            continue
        url = clean_url(row[2])
        entry = {
            "name": label,
            "contributes": clean(row[1]),
            "url": url,
            "interpretation": clean(row[3]),
        }
        if url:
            sources.append(entry)
        else:
            notes.append(entry)

    fields = [cell.value for cell in wb["Company Landscape"][1] if clean(cell.value)]

    return {
        "relevance_tiers": tiers,
        "external_sources": sources + SUPPLEMENTARY_SOURCES,
        "methodology_notes": notes,
        "field_dictionary": fields,
        "disclaimer": (
            "This is a research starting point, not a fully verified "
            "investment database. Company status, URLs, funding and other "
            "attributes must be checked against primary sources."
        ),
    }


def write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as fh:
        json.dump(payload, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    print(f"wrote {path.relative_to(REPO_ROOT)}")


def main() -> None:
    workbook_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_WORKBOOK
    if not workbook_path.exists():
        sys.exit(f"Workbook not found: {workbook_path}")

    wb = openpyxl.load_workbook(workbook_path, data_only=True)
    workbook_records = import_companies(wb["Company Landscape"])
    supplementary_records = [process_row(list(row)) for row in SUPPLEMENTARY_COMPANIES]
    companies = workbook_records + supplementary_records
    apply_corrections(companies)
    apply_world_model_review(companies)

    if len(workbook_records) != 117:
        print(f"WARNING: expected 117 workbook records, imported {len(workbook_records)}")

    seen_ids = Counter(c["id"] for c in companies)
    duplicates = [i for i, n in seen_ids.items() if n > 1]
    if duplicates:
        sys.exit(f"Duplicate company IDs between workbook and supplementary records: {duplicates}")

    last_verified = sorted(
        {c["last_verified"] for c in companies if c["last_verified"] and DATE_RE.match(c["last_verified"])}
    )
    generated_at = last_verified[-1] if last_verified else date.today().isoformat()

    unmatched = [c["id"] for c in companies if c["technology_category"] == FALLBACK_CATEGORY[0]]
    wm = [c for c in companies if c["world_model_focus"]]
    print(
        f"companies: {len(companies)} "
        f"({len(workbook_records)} workbook + {len(supplementary_records)} supplementary); "
        f"fallback-category companies: {len(unmatched)} -> {unmatched}"
    )
    print(f"world-model companies: {len(wm)} -> {[c['id'] for c in wm]}")
    print("category distribution:")
    for cat_id, n in Counter(c["technology_category"] for c in companies).most_common():
        print(f"  {cat_id}: {n}")

    meta = {
        "dataset": "world_models_company_landscape",
        "generated_at": generated_at,
        "source_workbook": workbook_path.name,
        "record_count": len(companies),
    }

    write_json(OUT_DIR / "companies.json", {**meta, "companies": companies})
    write_json(OUT_DIR / "technology-categories.json", {**meta, **build_technology_categories(companies)})
    write_json(OUT_DIR / "geography.json", {**meta, **build_geography(companies)})
    write_json(OUT_DIR / "research-sources.json", {**meta, **build_research_sources(wb)})


if __name__ == "__main__":
    main()
