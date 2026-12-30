import { createHash } from "node:crypto";
import type { ExtractedContract } from "./schema";
import hashes from "@/samples/hashes.json";
import sample1 from "@/samples/expected/sample-1.json";
import sample2 from "@/samples/expected/sample-2.json";
import sample3 from "@/samples/expected/sample-3.json";
import sample4 from "@/samples/expected/sample-4.json";
import sampleEn1 from "@/samples/expected/sample-en-1.json";
import sampleEn2 from "@/samples/expected/sample-en-2.json";
import sampleEn3 from "@/samples/expected/sample-en-3.json";
import sampleEn4 from "@/samples/expected/sample-en-4.json";

type Expected = typeof sample1;

// Turns a sample's known answers into what a perfect read would return.
export function asExtraction(expected: Expected): ExtractedContract {
  const { installments, tenantIdType, paymentCycle, unitArea, annualRent, ...rest } = expected;
  return {
    isEjarContract: true,
    ...rest,
    unitArea: String(unitArea),
    annualRent: String(annualRent),
    tenantIdType: tenantIdType as ExtractedContract["tenantIdType"],
    paymentCycle: paymentCycle as ExtractedContract["paymentCycle"],
    installments: installments.map((i) => ({ dueDateGregorian: i.dueDateGregorian, dueDateHijri: i.dueDateHijri, amount: String(i.amount) })),
    uncertainFields: [],
  };
}

const ANSWERS: Record<keyof typeof hashes, Expected> = {
  "sample-1": sample1,
  "sample-2": sample2,
  "sample-3": sample3,
  "sample-4": sample4,
  "sample-en-1": sampleEn1,
  "sample-en-2": sampleEn2,
  "sample-en-3": sampleEn3,
  "sample-en-4": sampleEn4,
};

// The known answers for one of our own sample PDFs, recognised by its fingerprint; null for any other
// file. The import falls back to this when the AI reader is unavailable, and says so on the page.
export function preparedSample(pdf: Uint8Array): ExtractedContract | null {
  const hash = createHash("sha256").update(pdf).digest("hex");
  const file = (Object.keys(hashes) as (keyof typeof hashes)[]).find((f) => hashes[f] === hash);
  return file ? asExtraction(ANSWERS[file]) : null;
}
