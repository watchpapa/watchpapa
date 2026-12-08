// Handing a drawn share card to the user.

export function downloadImage(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export const canShareImages = () => typeof navigator.share === "function" && typeof navigator.canShare === "function";

// Opens the system's share sheet, or downloads where it cannot take a picture.
export async function shareImage(blob, fileName, title, sharedName = fileName) {
  const file = new File([blob], sharedName, { type: blob.type });
  if (!canShareImages() || !navigator.canShare({ files: [file] })) {
    downloadImage(blob, fileName);
    return;
  }
  try {
    await navigator.share({ files: [file], title });
  } catch (error) {
    // Closing the share sheet is a choice, not a failure.
    if (error?.name !== "AbortError") throw error;
  }
}
