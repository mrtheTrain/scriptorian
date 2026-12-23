import type { MouseEvent } from "react";
import type { ReadingScope } from "../lib/askSources";
import { useAskView } from "./ask/AskView";
import { GatheredBar } from "./notebook/Gathering";
import Sheet from "./Sheet";

/** The study companion beside the text: about the open chapter or a verse, or the conversation begun elsewhere (`resume`). */
export default function AskPanel({
  scope,
  resume,
  draft,
  onConnect,
  onClose,
  onClickCapture,
}: {
  scope: ReadingScope;
  resume?: boolean;
  /** A question already typed, for the reader to send or change. */
  draft?: string;
  /** Opens the connection being gathered. */
  onConnect: () => void;
  onClose: () => void;
  onClickCapture?: (e: MouseEvent) => void;
}) {
  const { title, body, footer } = useAskView({ scope, resume, draft, onConnect });
  return (
    <Sheet
      label={`Ask about ${title}`}
      title={`Ask about ${title}`}
      onClose={onClose}
      onClickCapture={onClickCapture}
      bodyClassName="px-4 py-3"
      live
      footer={
        footer && (
          <>
            <GatheredBar onFinish={onConnect} />
            {footer}
          </>
        )
      }
    >
      {body}
    </Sheet>
  );
}
