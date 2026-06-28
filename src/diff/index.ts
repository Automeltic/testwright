import * as diff from 'diff';

export class DiffPreview {
  generateDiff(oldText: string, newText: string): string {
    const changes = diff.diffLines(oldText, newText);
    let result = '';

    for (const change of changes) {
      const prefix = change.added ? '+' : change.removed ? '-' : ' ';
      const lines = change.value.split('\n');
      for (const line of lines) {
        if (line === '') continue;
        result += `${prefix} ${line}\n`;
      }
    }

    return result;
  }

  generateColorDiff(oldText: string, newText: string): string {
    const changes = diff.diffLines(oldText, newText);
    let result = '';

    for (const change of changes) {
      if (change.added) {
        result += `\x1b[32m${change.value.split('\n').map(l => l ? `+ ${l}` : '').join('\n')}\x1b[0m\n`;
      } else if (change.removed) {
        result += `\x1b[31m${change.value.split('\n').map(l => l ? `- ${l}` : '').join('\n')}\x1b[0m\n`;
      } else {
        result += change.value;
      }
    }

    return result;
  }

  hasChanges(oldText: string, newText: string): boolean {
    return oldText !== newText;
  }
}
