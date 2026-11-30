export function wallPath(handle: string, tag?: string, cursor?: string) {
  const query = new URLSearchParams();
  if (tag) query.set("tag", tag);
  if (cursor) query.set("cursor", cursor);
  return "/@" + handle + (query.size ? "?" + query : "");
}

export function articlePath(handle: string, slug: string) {
  return wallPath(handle) + "/" + encodeURIComponent(slug);
}

export function imagePath(assetId: string, owner = false) {
  const id = encodeURIComponent(assetId);
  return owner ? "/api/me/assets/" + id + "/content" : "/media/" + id;
}
