/** Founder Intelligence public surface: the only import path for other packages. */
export * as founder from "../service";
export { founderAgents, founderTools, STRATEGY_SECTIONS } from "../agents";
export { registerFounderResponders, LENSES, type LensKey } from "../mock/responders";
export { analyse as analyseNumbers, sensitivity, toJson as numbersToJson, type Analysis } from "../calculators/unit-economics";
export { verdict as computeVerdict } from "../calculators/verdict";
export { deal as dealPersonas, quota, tally } from "../calculators/panel";
