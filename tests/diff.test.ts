import { DiffPreview } from '../src/diff';

describe('DiffPreview', () => {
  const diffPreview = new DiffPreview();

  test('generateDiff shows additions and deletions', () => {
    const oldText = 'line1\nline2\nline3\n';
    const newText = 'line1\nline2 modified\nline3\nline4\n';
    const result = diffPreview.generateDiff(oldText, newText);
    expect(result).toContain('- line2');
    expect(result).toContain('+ line2 modified');
    expect(result).toContain('+ line4');
  });

  test('hasChanges returns true for different texts', () => {
    expect(diffPreview.hasChanges('old', 'new')).toBe(true);
  });

  test('hasChanges returns false for identical texts', () => {
    expect(diffPreview.hasChanges('same', 'same')).toBe(false);
  });

  test('generateColorDiff includes color codes', () => {
    const result = diffPreview.generateColorDiff('old', 'new');
    expect(result).toContain('\x1b[31m');
    expect(result).toContain('\x1b[32m');
  });
});
