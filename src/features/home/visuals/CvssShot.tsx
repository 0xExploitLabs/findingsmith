import { CvssPanel } from "../../finding/CvssCalculator";
import { SAMPLE_VECTOR } from "../sample";

const noop = () => {};

/** The CVSS calculator scoring the sample finding, drawn with the app's own calculator. */
export function CvssShot() {
  return <CvssPanel vector={SAMPLE_VECTOR} onClose={noop} onUse={noop} />;
}
