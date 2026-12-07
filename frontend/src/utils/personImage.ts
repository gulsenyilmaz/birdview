import { resolveCommonsThumb } from "./commons";

const imageUrls = new Map<string, Promise<string | null>>();

async function getWikipediaImage(title: string): Promise<string | null> {
  const params = new URLSearchParams({
    action: "query",
    titles: title,
    redirects: "1",
    prop: "pageimages",
    format: "json",
    formatversion: "2",
    pithumbsize: "500",
    origin: "*",
  });
  const response = await fetch(`https://en.wikipedia.org/w/api.php?${params}`);
  if (!response.ok) return null;

  const data: { query?: { pages?: { thumbnail?: { source?: string } }[] } } =
    await response.json();
  return data.query?.pages?.[0]?.thumbnail?.source ?? null;
}

export function resolvePersonImage(
  name: string,
  imageUrl?: string | null,
): Promise<string | null> {
  const url = imageUrl?.trim();
  if (url && !/^https?:\/\/commons\.wikimedia\.org\/wiki\/(?:Special:FilePath\/|File:)/i.test(url)) {
    return Promise.resolve(url);
  }

  const key = JSON.stringify([name, url]);
  const cached = imageUrls.get(key);
  if (cached) return cached;

  const request = (async () => {
    const thumbnail = url ? await resolveCommonsThumb(url, 500).catch(() => null) : null;
    return thumbnail ?? await getWikipediaImage(name).catch(() => null);
  })().then(result => {
    if (!result) imageUrls.delete(key);
    return result;
  });

  imageUrls.set(key, request);
  return request;
}
