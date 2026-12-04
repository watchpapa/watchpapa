// Commit messages must follow Conventional Commits: type(scope): subject
// e.g. refactor(time): extract parseDateStr to remove duplicated date splitting
export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    // Body lines can be long, only the first line (the subject) is limited.
    "body-max-line-length": [0],
    "footer-max-line-length": [0],
  },
};
