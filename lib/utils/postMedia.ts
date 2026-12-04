export type PostMediaType = "image" | "video" | "file";

export function getPostMediaType(url: string): PostMediaType {
  const pathname = url.split(/[?#]/, 1)[0];
  if (/\.(jpe?g|png|gif|webp|bmp|svg|avif)$/i.test(pathname)) return "image";
  if (/\.(mp4|webm|ogg|ogv|mov|m4v|avi)$/i.test(pathname)) return "video";
  return "file";
}

export interface PostMediaItem {
  src: string;
  type: "image" | "video";
  fileIndex: number;
}
