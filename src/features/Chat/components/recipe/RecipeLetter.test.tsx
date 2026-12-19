import { fireEvent, render, screen, within } from '@testing-library/react';
import { RecipeLetter, RecipeLetterProps } from './RecipeLetter';

jest.mock('@/features/Recipe', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't reference top-level imports (babel-plugin-jest-hoist)
  const React = require('react');
  return {
    ScaledNum: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
    scaleAmount: (amount: string, ratio: number) => amount,
    CookingMode: ({
      cooked,
      onCookedChange,
    }: {
      cooked?: boolean;
      onCookedChange?: (cooked: boolean) => void;
    }) => (
      <div>
        <input
          type="checkbox"
          aria-label="I made this"
          defaultChecked={!!cooked}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => onCookedChange?.(e.target.checked)}
        />
      </div>
    ),
    ServingsStepper: ({
    servings,
    onDecrement,
    onIncrement,
    max = 20,
  }: {
    servings: number;
    onDecrement: () => void;
    onIncrement: () => void;
    max?: number;
  }) => (
    <div className="inline-flex">
      <button onClick={onDecrement} disabled={servings <= 1} aria-label="Decrease servings">−</button>
      <span>{servings}</span>
      <button onClick={onIncrement} disabled={servings >= max} aria-label="Increase servings">+</button>
    </div>
    ),
  };
});

jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const RECIPE: RecipeLetterProps['recipe'] = {
  title: 'Ginger Chicken',
  baseServings: 2,
  ingredients: [
    { name: 'chicken thigh', category: 'Protein', amount: '500', unit: 'g', note: undefined },
    { name: 'bok choy', category: 'Vegetable', amount: '1', unit: 'bunch', note: undefined },
  ],
  steps: [
    { title: 'Marinate', body: 'Toss chicken with soy.' },
    { title: 'Sear', body: 'High heat, one minute per side.' },
  ],
};

describe('ServingsStepper inside RecipeLetter', () => {
  it('shows the initial serving count as a bare number', () => {
    render(<RecipeLetter recipe={RECIPE} />);
    const stepper = screen.getByLabelText('Decrease servings').closest('.inline-flex') as HTMLElement;
    expect(within(stepper).getByText('2')).toBeInTheDocument();
  });

  it('does not render the word "servings" or "serving" in the stepper', () => {
    render(<RecipeLetter recipe={RECIPE} />);
    const stepperWrapper = screen.getByLabelText('Decrease servings').closest('.inline-flex') as HTMLElement;
    expect(stepperWrapper).not.toBeNull();
    expect(stepperWrapper.textContent).not.toMatch(/servings?/i);
  });

  it('does not render a ratio or "from" line at any count', () => {
    render(<RecipeLetter recipe={RECIPE} />);
    expect(screen.queryByText(/from/)).toBeNull();
    fireEvent.click(screen.getByLabelText('Increase servings'));
    expect(screen.queryByText(/from/)).toBeNull();
    expect(screen.queryByText(/×/)).toBeNull();
  });

  it('decrement button is disabled at 1 serving', () => {
    render(<RecipeLetter recipe={{ ...RECIPE, baseServings: 1 }} />);
    const dec = screen.getByLabelText('Decrease servings');
    expect(dec).toBeDisabled();
  });

  it('increment button is disabled at 20 servings', () => {
    render(<RecipeLetter recipe={RECIPE} />);
    const inc = screen.getByLabelText('Increase servings');
    for (let i = 2; i < 20; i++) fireEvent.click(inc);
    expect(inc).toBeDisabled();
  });

  it('clicking increment updates the displayed count', () => {
    render(<RecipeLetter recipe={RECIPE} />);
    const stepper = screen.getByLabelText('Increase servings').closest('.inline-flex') as HTMLElement;
    fireEvent.click(screen.getByLabelText('Increase servings'));
    expect(within(stepper).getByText('3')).toBeInTheDocument();
  });

  it('clicking decrement updates the displayed count', () => {
    render(<RecipeLetter recipe={RECIPE} />);
    const stepper = screen.getByLabelText('Decrease servings').closest('.inline-flex') as HTMLElement;
    fireEvent.click(screen.getByLabelText('Decrease servings'));
    expect(within(stepper).getByText('1')).toBeInTheDocument();
  });
});

describe('RecipeLetter ingredient grid', () => {
  it('renders all ingredient names', () => {
    render(<RecipeLetter recipe={RECIPE} />);
    expect(screen.getByText('chicken thigh')).toBeInTheDocument();
    expect(screen.getByText('bok choy')).toBeInTheDocument();
  });

  it('keeps the substitution note on an ingredient row', () => {
    render(
      <RecipeLetter
        recipe={{
          ...RECIPE,
          ingredients: [
            { name: 'bok choy', category: 'Vegetable', amount: '1', unit: 'bunch', note: 'or any leafy green' },
          ],
        }}
      />,
    );
    expect(screen.getByText(/or any leafy green/)).toBeInTheDocument();
  });
});

