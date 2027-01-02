let projectId = "";
export function setApiProject(id: string) { projectId = id; }
export function getApiProject() { return projectId; }

async function req<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (projectId) headers["X-Project-Id"] = projectId;
  const res = await fetch(path, {
    method, headers, credentials: "same-origin",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    window.dispatchEvent(new Event("auth:expired"));
    throw new Error("Please sign in.");
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const j = await res.json();
      if (typeof j.detail === "string") msg = j.detail;
      else if (Array.isArray(j.detail)) msg = j.detail.map((e: any) => e.msg ?? JSON.stringify(e)).join("; ");
    } catch { /* keep default */ }
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  get: <T>(path: string) => req<T>(path),
  post: <T>(path: string, body?: unknown) => req<T>(path, "POST", body ?? {}),
  patch: <T>(path: string, body: unknown) => req<T>(path, "PATCH", body),
  del: <T>(path: string) => req<T>(path, "DELETE"),
};

export const mediaUrl = (path: string) => `/media/${projectId}/${path}`;
export const exportUrl = (run: string, name: string) => `/api/exports/${run}/${name}?project=${projectId}`;
export const audioZipUrl = () => `/api/audio-zip?project=${projectId}`;

export function uploadModel<T>(name: string, files: File[], onProgress: (f: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const fd = new FormData();
    fd.append("name", name);
    for (const f of files) {
      fd.append("files", f);
      const rel = (f as any).webkitRelativePath as string | undefined;
      fd.append("paths", rel ? rel.split("/").slice(1).join("/") : f.name);
    }
    xhr.open("POST", "/api/models/upload");
    xhr.withCredentials = true;
    xhr.upload.onprogress = e => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status < 300) { resolve(JSON.parse(xhr.responseText)); return; }
      let msg = "Upload failed";
      try {
        const d = JSON.parse(xhr.responseText).detail;
        msg = typeof d === "string" ? d : Array.isArray(d) ? d.map((e: any) => e.msg).join("; ") : msg;
      } catch { /* keep default */ }
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error("Upload failed: connection lost"));
    xhr.send(fd);
  });
}