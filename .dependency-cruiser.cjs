module.exports = {
  extends: "./vendor/house-style/.dependency-cruiser.cjs",
  forbidden: [{ name: "no-circular", severity: "warn" }],
};
