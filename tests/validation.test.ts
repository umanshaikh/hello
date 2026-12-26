import { describe, expect, it } from "vitest";
import {
  createListingSchema,
  formatMoney,
  formatMultiple,
  majorToMinor,
  minorToMajor,
  registerSchema,
} from "@bm/shared";

describe("shared money helpers", () => {
  it("converts major/minor units without float drift", () => {
    expect(majorToMinor(125.5)).toBe(12550);
    expect(minorToMajor(12550)).toBe(125.5);
  });

  it("formats currency values and profit multiples safely", () => {
    expect(formatMoney(42000000, "USD")).toBe("$420,000");
    expect(formatMultiple(36000000, 1000000)).toBe("3.0x");
    expect(formatMultiple(36000000, 0)).toBeNull();
    expect(formatMultiple(36000000, null)).toBeNull();
  });
});

describe("auth & listing Zod validation", () => {
  it("rejects weak passwords on registration", () => {
    const result = registerSchema.safeParse({
      displayName: "Alex",
      email: "alex@example.com",
      password: "weakpassword",
      accountIntent: "seller",
      acceptTerms: true,
    });
    expect(result.success).toBe(false);
  });

  it("accepts strong registration payload", () => {
    const result = registerSchema.safeParse({
      displayName: "Alex Rivera",
      email: "alex@example.com",
      password: "StrongPassword123",
      accountIntent: "both",
      acceptTerms: true,
    });
    expect(result.success).toBe(true);
  });

  it("rejects negative asking prices and javascript: URLs", () => {
    const badPrice = createListingSchema.safeParse({
      title: "Valid SaaS Headline",
      tagline: "Short summary of a SaaS product",
      description:
        "This is a sufficiently long description of the software product and its recurring model.",
      category: "saas",
      askingPriceMinor: -500,
      businessAgeMonths: 12,
    });
    expect(badPrice.success).toBe(false);

    const badUrl = createListingSchema.safeParse({
      title: "Valid SaaS Headline",
      tagline: "Short summary of a SaaS product",
      description:
        "This is a sufficiently long description of the software product and its recurring model.",
      category: "saas",
      askingPriceMinor: 5000000,
      businessAgeMonths: 12,
      websiteUrlPrivate: "javascript:alert(1)",
    });
    expect(badUrl.success).toBe(false);
  });
});
