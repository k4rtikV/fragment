export function commentView(comment) {
  return {
    id: String(comment._id),
    author: {
      id: String(comment.userId),
      username: comment.username,
      displayName: comment.displayName,
    },
    text: comment.text,
    createdAt: comment.createdAt,
  };
}
