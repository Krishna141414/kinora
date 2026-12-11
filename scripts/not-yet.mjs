// Placeholder for root scripts whose phase hasn't arrived yet (see BUILD_PROMPT.md).
const [name, phase] = process.argv.slice(2);
console.error(
  `"npm run ${name}" isn't built yet. It arrives in Phase ${phase} (see BUILD_PROMPT.md).`,
);
process.exit(1);
