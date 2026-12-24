// The half of the directory's check that eslint does not do: Obsidian's own
// rules for stylesheets, without the formatting rules its config builds on,
// which the directory does not report.
import obsidianmd from "stylelint-config-obsidianmd";

export default {
  plugins: obsidianmd.plugins,
  rules: obsidianmd.rules,
};
