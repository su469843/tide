export function withJpegAlias(types: string[]): string[] {
  if (!types.includes("jpg") || types.includes("jpeg")) return types
  const next = [...types]
  next.splice(next.indexOf("jpg") + 1, 0, "jpeg")
  return next
}
