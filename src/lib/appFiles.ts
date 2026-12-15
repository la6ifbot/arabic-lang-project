// Handing a file to someone using the iPhone app. Its web view can't download a file (the owner, 15 Dec 2026:
// "Download my data … when I press it, nothing happens"), so the file is written to the app's cache folder
// and given to iOS's share sheet, whose "Save to Files" keeps it (or Mail, AirDrop…). Like saving a card's
// image (src/share/share.ts, saveImageInApp). The plugins load only here.

/** Shares a text file; resolves `false` when the sheet is closed without a choice. */
export async function shareTextFile(name: string, text: string): Promise<boolean> {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  try {
    await Share.share({ files: [uri] });
    return true;
  } catch (e) {
    if (/cancel/i.test(String((e as Error | null)?.message ?? e))) return false;
    throw e;
  }
}
