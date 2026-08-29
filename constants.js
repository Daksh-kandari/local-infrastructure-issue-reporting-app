// Shared vocabulary — mirrored in public/app.js for rendering.
// Category colors follow the real APWA utility-locate marking codes
// (the spray-paint colors crews use before digging).

const CATEGORIES = [
  { id: "road", label: "Pothole / Road", color: "#FF6FB2" },
  { id: "electric", label: "Streetlight / Electrical", color: "#E63946" },
  { id: "water", label: "Water Main / Leak", color: "#2E9BFF" },
  { id: "sewer", label: "Sewer / Drainage", color: "#2FBF71" },
  { id: "gas", label: "Gas / Hazard Smell", color: "#FFD23F" },
  { id: "signal", label: "Signal / Signage", color: "#FF8A2B" },
  { id: "other", label: "Other", color: "#C9CDD1" },
];

const STATUSES = ["reported", "acknowledged", "in_progress", "resolved"];

const SEVERITIES = ["low", "medium", "high"];

const ROLES = ["reporter", "resolver"];

module.exports = { CATEGORIES, STATUSES, SEVERITIES, ROLES };
