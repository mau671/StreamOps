import * as React from "react";
import { NumericFormat, type NumericFormatProps } from "react-number-format";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface NumberInputProps extends Omit<
  NumericFormatProps,
  "value" | "onValueChange"
> {
  stepper?: number;
  thousandSeparator?: string;
  placeholder?: string;
  defaultValue?: number;
  min?: number;
  max?: number;
  value?: number;
  suffix?: string;
  prefix?: string;
  onValueChange?: (value: number | undefined) => void;
  fixedDecimalScale?: boolean;
  decimalScale?: number;
}

export const NumberInput = React.forwardRef<HTMLInputElement, NumberInputProps>(
  (
    {
      stepper,
      thousandSeparator,
      placeholder,
      defaultValue,
      min = -Infinity,
      max = Infinity,
      onValueChange,
      fixedDecimalScale = false,
      decimalScale = 0,
      suffix,
      prefix,
      value: controlledValue,
      ...props
    },
    ref
  ) => {
    const inputRef = React.useRef<HTMLInputElement | null>(null);
    const [value, setValue] = React.useState<number | undefined>(
      controlledValue ?? defaultValue
    );

    const setRefs = React.useCallback(
      (node: HTMLInputElement | null) => {
        inputRef.current = node;

        if (!ref) {
          return;
        }

        if (typeof ref === "function") {
          ref(node);
          return;
        }

        ref.current = node;
      },
      [ref]
    );

    const safeStep = stepper ?? 1;

    const handleIncrement = React.useCallback(() => {
      setValue((prev) => {
        const next = prev === undefined ? safeStep : prev + safeStep;
        const normalized = Math.min(next, max);
        onValueChange?.(normalized);
        return normalized;
      });
    }, [max, onValueChange, safeStep]);

    const handleDecrement = React.useCallback(() => {
      setValue((prev) => {
        const next = prev === undefined ? -safeStep : prev - safeStep;
        const normalized = Math.max(next, min);
        onValueChange?.(normalized);
        return normalized;
      });
    }, [min, onValueChange, safeStep]);

    React.useEffect(() => {
      const handleKeyDown = (event: KeyboardEvent) => {
        if (document.activeElement !== inputRef.current) {
          return;
        }

        if (event.key === "ArrowUp") {
          event.preventDefault();
          handleIncrement();
          return;
        }

        if (event.key === "ArrowDown") {
          event.preventDefault();
          handleDecrement();
        }
      };

      window.addEventListener("keydown", handleKeyDown);
      return () => {
        window.removeEventListener("keydown", handleKeyDown);
      };
    }, [handleDecrement, handleIncrement]);

    React.useEffect(() => {
      if (controlledValue !== undefined) {
        setValue(controlledValue);
      }
    }, [controlledValue]);

    const handleChange = (values: {
      value: string;
      floatValue: number | undefined;
    }) => {
      const newValue =
        values.floatValue === undefined ? undefined : values.floatValue;
      setValue(newValue);
      onValueChange?.(newValue);
    };

    const handleBlur = () => {
      if (value === undefined) {
        return;
      }

      if (value < min) {
        setValue(min);
        onValueChange?.(min);
        return;
      }

      if (value > max) {
        setValue(max);
        onValueChange?.(max);
      }
    };

    return (
      <div className="flex h-8 w-full items-stretch">
        <NumericFormat
          value={value}
          onValueChange={handleChange}
          thousandSeparator={thousandSeparator}
          decimalScale={decimalScale}
          fixedDecimalScale={fixedDecimalScale}
          allowNegative={min < 0}
          valueIsNumericString
          onBlur={handleBlur}
          max={max}
          min={min}
          suffix={suffix}
          prefix={prefix}
          customInput={Input}
          placeholder={placeholder}
          className="h-full rounded-r-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          getInputRef={setRefs}
          {...props}
        />

        <div className="grid h-full w-8 grid-rows-2 overflow-hidden rounded-r-lg border border-l-0 border-input">
          <Button
            aria-label="Increase value"
            className="h-full min-h-0 rounded-none border-0 border-b border-input px-0"
            variant="outline"
            onClick={handleIncrement}
            disabled={value !== undefined ? value >= max : false}
            type="button"
          >
            <ChevronUpIcon />
          </Button>
          <Button
            aria-label="Decrease value"
            className="h-full min-h-0 rounded-none border-0 px-0"
            variant="outline"
            onClick={handleDecrement}
            disabled={value !== undefined ? value <= min : false}
            type="button"
          >
            <ChevronDownIcon />
          </Button>
        </div>
      </div>
    );
  }
);

NumberInput.displayName = "NumberInput";
