import sample1 from "@/samples/expected/sample-1.json";
import type { ContractExtractor } from "./extractor";
import { asExtraction, preparedSample } from "./prepared";

export { asExtraction };

// Local work and browser tests without an API key (AQDI_MOCK_EXTRACTOR=1): returns a sample PDF's
// known answers; any other PDF comes back as sample 1.
export const mockExtractor: ContractExtractor = {
  async extract(pdf) {
    return preparedSample(pdf) ?? asExtraction(sample1);
  },
};
