/** Browser-safe exports (no server dependencies). */
export { analyse as analyseNumbers, sensitivity, toJson as numbersToJson } from "../calculators/unit-economics";
export const LENS_OPTIONS = [
  { key: "economics", name: "Offer economics", focus: "whether each sale makes money and how fast cash comes back" },
  { key: "contrarian", name: "Contrarian market view", focus: "what the crowd is missing, and whether the timing is right" },
  { key: "craft", name: "Product and experience", focus: "whether the product is simple, specific and worth talking about" },
  { key: "risk", name: "Downside and risk", focus: "what breaks first and how much it costs to find out" },
  { key: "customer", name: "Customer voice", focus: "whether the people described will change a habit for this" },
] as const;
