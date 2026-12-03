import next from "eslint-config-next/core-web-vitals";
export default [
  ...next,
  { ignores: [".next/**", ".runtime/**", "next-env.d.ts", "test-results/**"] },
  { rules: { "react-hooks/set-state-in-effect": "off" } },
];
