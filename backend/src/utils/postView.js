export function postView(post, viewerId) {
  return {
    id: String(post._id),
    author: {
      id: String(post.author.userId),
      displayName: post.author.displayName,
      username: post.author.username,
    },
    text: post.text ?? '',
    image: post.image
      ? {
          url: post.image.url,
          width: post.image.width,
          height: post.image.height,
        }
      : null,
    createdAt: post.createdAt,
    editedAt: post.editedAt ?? null,
    version: post.contentVersion ?? 0,
    likesCount: post.likesCount ?? post.likes?.length ?? 0,
    commentsCount: post.commentsCount ?? post.comments?.length ?? 0,
    likedByMe: Boolean(
      viewerId &&
      (post.likedByMe ?? post.likes?.some((like) => String(like.userId) === String(viewerId))),
    ),
  };
}
