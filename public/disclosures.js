// State-specific disclosures for the holiday coupon.
// States without their own entry use GENERIC. The Customer Notice is the same
// everywhere, so it lives in index.html inside the coupon.

const GENERIC = {
  additional:
    "Limit one coupon per customer per loan. You must present this coupon at origination (in-store or online) or with your payment (in-store only) for the discount to apply. Certain other restrictions apply. See store for details.",
};

const BY_STATE = {
  TX: {
    additional:
      "Limit one coupon per customer per loan. Coupon applies only to CSO fees on the original transaction. You must present this coupon at origination (in-store or online) or with your payment (in-store only) for the discount to apply. Loans are made by Palmetto Lending, L.P. (the “lender”). Credit approval is subject to the lender’s credit underwriting standards. The lender requires certain supporting documentation with each new credit application. Prior to obtaining a loan, applicant must retain QC Financial Services of Texas, Inc. as a credit services organization. Certain other restrictions apply. See store for details.",
  },
  TN: {
    additional:
      "Limit one coupon per customer per loan. Coupon cannot be used on lines of credit. You must present this coupon at origination (in-store or online) or with your payment (in-store only) for the discount to apply. Certain other restrictions apply. See store for details.",
  },
  OK: {
    additional:
      "Limit one coupon per customer per loan. You must present this coupon at origination (in-store or online) or with your payment (in-store only) for the discount to apply. All transactions are subject to state database eligibility. Certain other restrictions apply. See store for details.",
  },
  NV: {
    stateLabel: "NV State Disclosure",
    state:
      "Deferred deposit, high-interest, and title loans should be used for short-term financial needs only and not as a long-term financial solution. Customers with credit difficulties should seek credit counseling before entering into any deferred deposit, high-interest, or title loan transaction.",
    additional:
      "Limit one coupon per customer per loan. You must present this coupon at origination (in-store or online) or with your payment (in-store only) for the discount to apply. All transactions subject to state database eligibility. Certain other restrictions apply. See store for details.",
  },
  KS: {
    additional:
      "Limit one coupon per customer per loan. Coupon cannot be used on lines of credit. You must present this coupon at origination (in-store or online) or with your payment (in-store only) for the discount to apply. Certain other restrictions apply. See store for details.",
  },
  ID: {
    additional:
      "Limit one coupon per customer per loan. You must present this coupon at origination (in-store or online) or with your payment (in-store only) for the discount to apply. Certain other restrictions apply. See store for details.",
  },
};

// The 12 states where the offer is available (for the picker).
export const STATES = [
  ["AL", "Alabama"], ["ID", "Idaho"], ["KS", "Kansas"], ["LA", "Louisiana"],
  ["MS", "Mississippi"], ["MO", "Missouri"], ["NV", "Nevada"], ["OK", "Oklahoma"],
  ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["WI", "Wisconsin"],
];

/** Returns [{label, text}, ...] for a state code (or anything else → generic). */
export function disclosuresFor(code) {
  const d = BY_STATE[String(code || "").toUpperCase()] || GENERIC;
  const out = [];
  if (d.state) out.push({ label: d.stateLabel, text: d.state });
  out.push({ label: "*Additional Disclosures", text: d.additional });
  return out;
}
