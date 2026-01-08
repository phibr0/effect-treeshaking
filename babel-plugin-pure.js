const PURE_ANNOTATION = "#__PURE__";
const NO_SIDE_EFFECTS_ANNOTATION = "#__NO_SIDE_EFFECTS__";

const hasAnnotation = (node, pattern) => {
  const { leadingComments } = node;
  if (!leadingComments) {
    return false;
  }
  return leadingComments.some((comment) => pattern.test(comment.value));
};

const isPureAnnotated = (node) => hasAnnotation(node, /[@#]__PURE__/);

const isNoSideEffectsAnnotated = (node) =>
  hasAnnotation(node, /[@#]__NO_SIDE_EFFECTS__/);

const annotateAsPure = (path) => {
  if (isPureAnnotated(path.node)) {
    return;
  }
  path.addComment("leading", PURE_ANNOTATION);
};

const annotateAsNoSideEffects = (path) => {
  if (isNoSideEffectsAnnotated(path.node)) {
    return;
  }
  path.addComment("leading", NO_SIDE_EFFECTS_ANNOTATION);
};

const hasCallableParent = ({ parentPath }) =>
  parentPath.isCallExpression() || parentPath.isNewExpression();

const isUsedAsCallee = (path) => {
  if (!hasCallableParent(path)) {
    return false;
  }
  return path.parentPath.get("callee") === path;
};

const isInCallee = (path) => {
  do {
    path = path.parentPath;
    if (isUsedAsCallee(path)) {
      return true;
    }
  } while (!path.isStatement() && !path.isFunction());
  return false;
};

const isExecutedDuringInitialization = (path) => {
  let functionParent = path.getFunctionParent();
  while (functionParent) {
    if (!isUsedAsCallee(functionParent)) {
      return false;
    }
    functionParent = functionParent.getFunctionParent();
  }
  return true;
};

const isInAssignmentContext = (path) => {
  const statement = path.getStatementParent();
  let parentPath;
  do {
    ({ parentPath } = parentPath || path);
    if (
      parentPath.isVariableDeclaration() ||
      parentPath.isAssignmentExpression() ||
      parentPath.isClass()
    ) {
      return true;
    }
  } while (parentPath !== statement);
  return false;
};

const callableExpressionVisitor = (path) => {
  if (isUsedAsCallee(path) || isInCallee(path)) {
    return;
  }
  if (!isExecutedDuringInitialization(path)) {
    return;
  }
  if (
    !isInAssignmentContext(path) &&
    !path.getStatementParent().isExportDefaultDeclaration()
  ) {
    return;
  }
  annotateAsPure(path);
};

const functionDeclarationVisitor = (path) => {
  annotateAsNoSideEffects(path);
};

const functionExpressionVisitor = (path) => {
  const { parentPath } = path;
  if (
    (parentPath.isVariableDeclarator() && parentPath.get("init") === path) ||
    (parentPath.isAssignmentExpression() && parentPath.get("right") === path)
  ) {
    annotateAsNoSideEffects(path);
  }
};

export default () => ({
  name: "annotate-pure-calls",
  visitor: {
    "CallExpression|NewExpression": callableExpressionVisitor,
    FunctionDeclaration: functionDeclarationVisitor,
    "FunctionExpression|ArrowFunctionExpression": functionExpressionVisitor,
  },
});
