import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export function TrainingVideo({ url, title }: { url: string; title: string }) {
  const privatePrefix = "storage://partner-materials/";
  const privateVideo = url.startsWith(privatePrefix);
  const video = useQuery({
    queryKey: ["training-video", url],
    queryFn: async () => {
      if (!privateVideo) return url;
      const { data, error } = await supabase.storage.from("partner-materials")
        .createSignedUrl(url.slice(privatePrefix.length), 7200);
      if (error) throw error;
      return data.signedUrl;
    },
    staleTime: 60 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    retry: false,
  });
  if (video.isPending) return <p role="status" className="mt-4">Preparando vídeo…</p>;
  if (video.isError) return <div className="mt-4 space-y-2"><p role="alert">Não foi possível carregar o vídeo.</p><Button variant="outline" onClick={() => void video.refetch()}>Tentar novamente</Button></div>;
  if (!privateVideo && !/\.mp4(?:[?#]|$)/i.test(url)) {
    return <a className="mt-3 inline-block underline" href={url} target="_blank" rel="noreferrer">Assistir à aula em vídeo</a>;
  }
  return <div className="my-4 overflow-hidden rounded-xl border bg-muted">
    <video key={video.data} aria-label={`Vídeo: ${title}`} className="aspect-video w-full" controls playsInline preload="none" src={video.data}>
      Seu navegador não suporta reprodução de vídeo.
    </video>
    <p className="px-4 py-2 text-xs text-muted-foreground">Demonstração com dados fictícios. Use os controles para reproduzir, pausar ou abrir em tela cheia.</p>
  </div>;
}