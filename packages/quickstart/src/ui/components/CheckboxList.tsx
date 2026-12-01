import { useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { Colors, Icons } from '../styles.js';

type CheckboxOption<T extends string> = {
  label: string;
  value: T;
};

type CheckboxListProps<T extends string> = {
  options: CheckboxOption<T>[];
  onSubmit: (values: T[]) => void;
};

/**
 * A multi-select that always shows a checkbox per option, so it reads as
 * "pick any number" before anything is selected (`@inkjs/ui` MultiSelect only
 * marks options once they are selected).
 */
export function CheckboxList<T extends string>({ options, onSubmit }: CheckboxListProps<T>) {
  const [focused, setFocused] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<T>>(new Set());

  useInput((input, key) => {
    if (key.upArrow) setFocused((i) => (i - 1 + options.length) % options.length);
    if (key.downArrow) setFocused((i) => (i + 1) % options.length);
    if (input === ' ') {
      const value = options[focused]!.value;
      setSelected((prev) => {
        const next = new Set(prev);
        if (!next.delete(value)) next.add(value);
        return next;
      });
    }
    if (key.return) onSubmit(options.map((o) => o.value).filter((v) => selected.has(v)));
  });

  return (
    <Box flexDirection="column">
      {options.map((option, i) => {
        const isFocused = i === focused;
        const isSelected = selected.has(option.value);
        return (
          <Box key={option.value} gap={1}>
            <Text color={Colors.accent}>{isFocused ? Icons.arrow : ' '}</Text>
            <Text color={isSelected ? Colors.success : Colors.muted}>
              {isSelected ? Icons.checkboxOn : Icons.checkboxOff}
            </Text>
            <Text bold={isFocused} underline={isFocused}>
              {option.label}
            </Text>
          </Box>
        );
      })}
      <Box marginTop={1}>
        <Text color={Colors.muted}>
          {selected.size} of {options.length} selected
        </Text>
      </Box>
    </Box>
  );
}
