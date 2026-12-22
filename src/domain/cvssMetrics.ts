/**
 * The CVSS 3.1 base metrics, in the order the vector lists them, with the
 * question each one answers: what the calculator asks and the site explains.
 */
export const CVSS31_METRICS = [
  {
    key: "AV",
    name: "Attack vector",
    hint: "Where the attacker has to be",
    values: [
      ["N", "Network"],
      ["A", "Adjacent"],
      ["L", "Local"],
      ["P", "Physical"],
    ],
  },
  {
    key: "AC",
    name: "Attack complexity",
    hint: "Conditions outside the attacker's control",
    values: [
      ["L", "Low"],
      ["H", "High"],
    ],
  },
  {
    key: "PR",
    name: "Privileges required",
    hint: "Access needed before the attack",
    values: [
      ["N", "None"],
      ["L", "Low"],
      ["H", "High"],
    ],
  },
  {
    key: "UI",
    name: "User interaction",
    hint: "Whether someone else has to act",
    values: [
      ["N", "None"],
      ["R", "Required"],
    ],
  },
  {
    key: "S",
    name: "Scope",
    hint: "Whether it reaches beyond the vulnerable component",
    values: [
      ["U", "Unchanged"],
      ["C", "Changed"],
    ],
  },
  {
    key: "C",
    name: "Confidentiality",
    hint: "Data the attacker can read",
    values: [
      ["N", "None"],
      ["L", "Low"],
      ["H", "High"],
    ],
  },
  {
    key: "I",
    name: "Integrity",
    hint: "Data the attacker can change",
    values: [
      ["N", "None"],
      ["L", "Low"],
      ["H", "High"],
    ],
  },
  {
    key: "A",
    name: "Availability",
    hint: "Service the attacker can deny",
    values: [
      ["N", "None"],
      ["L", "Low"],
      ["H", "High"],
    ],
  },
] as const;
