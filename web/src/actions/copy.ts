export type RowNoun = "conversation" | "message";

export function rowNoun(conversationView: boolean): RowNoun {
  return conversationView ? "conversation" : "message";
}

export function nounFor(count: number, noun: RowNoun = "conversation"): string {
  return count === 1 ? noun : `${noun}s`;
}

export function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface ActionCopy {
  done: (count: number, noun?: RowNoun) => string;
  failed: (count: number, noun?: RowNoun) => string;
}

const TOKEN = /\{(n|thing|things|Thing|Things)\}/g;

function fill(template: string, count: number, noun: RowNoun): string {
  return template.replace(TOKEN, (_, token: string) => {
    switch (token) {
      case "n":
        return count.toLocaleString();
      case "thing":
        return noun;
      case "things":
        return `${noun}s`;
      case "Thing":
        return capitalised(noun);
      default:
        return capitalised(`${noun}s`);
    }
  });
}

export function actionCopy(oneDone: string, manyDone: string, oneFailed: string, manyFailed: string): ActionCopy {
  return {
    done: (count, noun = "conversation") => fill(count === 1 ? oneDone : manyDone, count, noun),
    failed: (count, noun = "conversation") => fill(count === 1 ? oneFailed : manyFailed, count, noun),
  };
}
