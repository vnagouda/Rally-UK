/**
 * Windows Named Pipe HTTP Client using Node built-in `node:http`
 * Spec: ADR-0002, test_harness_design.md §3
 */

import http from "node:http";

export interface HttpResponse<T = any> {
  status: number;
  headers: Headers;
  data: T;
  ok: boolean;
}

export class E2ETestClient {
  private pipeName: string;
  private agent: http.Agent;

  constructor(pipeName: string) {
    this.pipeName = pipeName;
    this.agent = new http.Agent({
      keepAlive: true,
      maxSockets: 4,
    });
  }

  private rawRequest(
    path: string,
    method: string,
    headers: Record<string, string>,
    body?: string
  ): Promise<{ status: number; headers: Headers; text: string }> {
    return new Promise((resolve, reject) => {
      const parsed = new URL(path, "http://localhost");
      const encodedPath = parsed.pathname + parsed.search;
      const reqHeaders: Record<string, string | number> = { ...headers };
      if (body !== undefined) {
        reqHeaders["Content-Length"] = Buffer.byteLength(body, "utf8");
      }

      const req = http.request(
        {
          agent: this.agent,
          socketPath: this.pipeName,
          path: encodedPath,
          method,
          headers: reqHeaders,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk) =>
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
          );
          res.on("end", () => {
            const respHeaders = new Headers();
            for (const [k, v] of Object.entries(res.headers)) {
              if (Array.isArray(v)) {
                for (const item of v) respHeaders.append(k, item);
              } else if (v !== undefined) {
                respHeaders.set(k, v);
              }
            }
            resolve({
              status: res.statusCode ?? 0,
              headers: respHeaders,
              text: Buffer.concat(chunks).toString("utf8"),
            });
          });
        }
      );

      req.on("error", reject);
      if (body !== undefined) {
        req.write(body);
      }
      req.end();
    });
  }

  async request<T = any>(
    path: string,
    options: {
      method?: string;
      body?: any;
      headers?: Record<string, string>;
    } = {}
  ): Promise<HttpResponse<T>> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    };
    const method = options.method || "GET";
    const bodyStr =
      options.body !== undefined
        ? typeof options.body === "string"
          ? options.body
          : JSON.stringify(options.body)
        : undefined;

    let res: { status: number; headers: Headers; text: string } | undefined;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        res = await this.rawRequest(path, method, headers, bodyStr);
        break;
      } catch (err: any) {
        if (attempt === 4) throw err;
        await new Promise((r) => setTimeout(r, 10));
      }
    }
    if (!res) throw new Error("Request failed");

    let data: any = null;
    const contentType = res.headers.get("content-type");
    if (contentType?.includes("application/json")) {
      data = res.text ? JSON.parse(res.text) : null;
    } else {
      data = res.text ? res.text : null;
    }

    return {
      status: res.status,
      headers: res.headers,
      data: data as T,
      ok: res.status >= 200 && res.status < 300,
    };
  }

  async get<T = any>(path: string, headers: Record<string, string> = {}): Promise<HttpResponse<T>> {
    return this.request<T>(path, { method: "GET", headers });
  }

  async post<T = any>(path: string, body?: any, headers: Record<string, string> = {}): Promise<HttpResponse<T>> {
    return this.request<T>(path, { method: "POST", body, headers });
  }

  async patch<T = any>(path: string, body?: any, headers: Record<string, string> = {}): Promise<HttpResponse<T>> {
    return this.request<T>(path, { method: "PATCH", body, headers });
  }

  async put<T = any>(path: string, body?: any, headers: Record<string, string> = {}): Promise<HttpResponse<T>> {
    return this.request<T>(path, { method: "PUT", body, headers });
  }

  async delete<T = any>(path: string, headers: Record<string, string> = {}): Promise<HttpResponse<T>> {
    return this.request<T>(path, { method: "DELETE", headers });
  }

  async close(): Promise<void> {
    this.agent.destroy();
  }
}
