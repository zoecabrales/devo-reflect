// Babel plugin for the tests. Jest can't run import() itself, and Expo's
// preset leaves it for Metro. This turns the app's import("….json") calls (the
// Bible books) into the same thing with require().
module.exports = ({ template, types: t }) => {
  const load = template.expression(
    "Promise.resolve().then(() => ({ default: require(SOURCE) }))",
  );
  const replace = (path, source) => {
    if (t.isStringLiteral(source) && source.value.endsWith(".json")) {
      path.replaceWith(load({ SOURCE: source }));
    }
  };
  return {
    visitor: {
      CallExpression(path) {
        if (t.isImport(path.node.callee)) replace(path, path.node.arguments[0]);
      },
      ImportExpression(path) {
        replace(path, path.node.source);
      },
    },
  };
};
