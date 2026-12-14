// Tailwind v4 is used only for its base CSS reset (`@import "tailwindcss"` in globals.css).
// It handles vendor prefixes itself, so autoprefixer is not needed.
module.exports = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};
