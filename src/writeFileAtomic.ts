import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";

/** Writes next to the target and renames, so that a crash leaves no half file. Makes the folder too. */
export const writeFileAtomic = async (file: string, text: string): Promise<void> => {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(`${file}.tmp`, text);
  await rename(`${file}.tmp`, file);
};
