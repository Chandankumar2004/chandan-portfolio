import { FaCode, FaCube, FaFlask, FaGamepad, FaGift, FaGlobe, FaHeart, FaLayerGroup, FaStar } from "react-icons/fa6";

export const categoryIcons = {
  "love-letters": FaHeart,
  animations: FaStar,
  "3d-creations": FaCube,
  "ui-designs": FaLayerGroup,
  "greeting-cards": FaGift,
  "mini-games": FaGamepad,
  "website-templates": FaGlobe,
  experiments: FaFlask,
};

export const categoryGradients = {
  "love-letters": "from-rose-500/50 via-fuchsia-500/30 to-violet-600/40",
  animations: "from-pink-500/50 via-rose-400/25 to-purple-500/40",
  "3d-creations": "from-violet-500/50 via-indigo-500/30 to-blue-500/40",
  "ui-designs": "from-cyan-400/40 via-sky-500/25 to-violet-500/40",
  "greeting-cards": "from-amber-400/40 via-orange-400/25 to-rose-500/40",
  "mini-games": "from-emerald-400/40 via-teal-500/25 to-cyan-500/40",
  "website-templates": "from-blue-500/50 via-violet-500/30 to-fuchsia-500/40",
  experiments: "from-fuchsia-500/50 via-purple-500/30 to-violet-600/40",
};

export const getCategoryIcon = (category) => categoryIcons[category] || FaCode;

export const getCategoryGradient = (category) =>
  categoryGradients[category] || categoryGradients.experiments;
