export function loadLocalEnv(): void {
  try {
    process.loadEnvFile();
  } catch (error) {
    if (!isMissingEnvFileError(error)) {
      throw error;
    }
  }
}

function isMissingEnvFileError(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
