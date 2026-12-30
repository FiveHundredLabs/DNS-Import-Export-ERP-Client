import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
import { InfoHint } from '../components/ui/info-hint';
import { Button } from '../components/ui/button';

function TestModalHarness({
  initialOpen = true,
  onOpenChangeSpy,
}: {
  initialOpen?: boolean;
  onOpenChangeSpy?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(initialOpen);
  const handleChange = (next: boolean) => {
    setOpen(next);
    onOpenChangeSpy?.(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleChange} size="xl">
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-1.5">
            <DialogTitle>Standardized ERP Modal</DialogTitle>
            <InfoHint
              title="Additional Guidance"
              label="Modal guidance info"
              content="Only essential guidance is revealed on click."
            />
          </div>
        </DialogHeader>
        <div className="space-y-3">
          <p>Clean body content</p>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => handleChange(false)}>
            Cancel
          </Button>
          <Button type="button">Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

describe('Shared Modal UI/UX Standardization (Dialog & InfoHint)', () => {
  it('renders a single scroll container, clearly visible close button, and links aria-labelledby to DialogTitle', () => {
    const onOpenChangeSpy = vi.fn();
    render(<TestModalHarness onOpenChangeSpy={onOpenChangeSpy} />);

    const dialog = screen.getByRole('dialog', { name: /Standardized ERP Modal/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    // Outer dialog frame uses overflow-hidden while a single inner container handles vertical scrolling
    expect(dialog.className).toContain('overflow-hidden');
    expect(dialog.className).not.toContain('overflow-y-auto');
    const scrollableChildren = dialog.querySelectorAll('.overflow-y-auto');
    expect(scrollableChildren.length).toBe(1);

    // Close button is clearly rendered, accessible, and closes the dialog cleanly
    const closeBtn = screen.getByRole('button', { name: 'Close dialog' });
    expect(closeBtn).toBeInTheDocument();
    expect(closeBtn.className).toContain('h-8');
    expect(closeBtn.className).toContain('w-8');
    expect(closeBtn.className).toContain('border');

    fireEvent.click(closeBtn);
    expect(onOpenChangeSpy).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('dialog', { name: /Standardized ERP Modal/i })).not.toBeInTheDocument();
  });

  it('opens InfoHint popover on click and pressing Escape closes only the hint without closing the parent Dialog', () => {
    const onOpenChangeSpy = vi.fn();
    render(<TestModalHarness onOpenChangeSpy={onOpenChangeSpy} />);

    expect(screen.queryByText('Only essential guidance is revealed on click.')).not.toBeInTheDocument();

    const infoTrigger = screen.getByRole('button', { name: 'Modal guidance info' });
    fireEvent.click(infoTrigger);

    expect(screen.getByText('Additional Guidance')).toBeInTheDocument();
    expect(screen.getByText('Only essential guidance is revealed on click.')).toBeInTheDocument();

    // First Escape closes only the InfoHint popover
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText('Only essential guidance is revealed on click.')).not.toBeInTheDocument();
    expect(onOpenChangeSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /Standardized ERP Modal/i })).toBeInTheDocument();

    // Second Escape closes the parent Dialog
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onOpenChangeSpy).toHaveBeenCalledWith(false);
  });

  it('sanitizes legacy overflow-y-auto passed to Dialog className so duplicate scrollbars cannot occur', () => {
    render(
      <Dialog open={true} onOpenChange={vi.fn()} className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Legacy Caller Modal</DialogTitle>
        </DialogHeader>
        <div>Body</div>
      </Dialog>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Legacy Caller Modal' });
    expect(dialog.className).not.toContain('overflow-y-auto');
    expect(dialog.querySelectorAll('.overflow-y-auto').length).toBe(1);
  });

  it('locks body scroll while open and restores it cleanly across nested dialogs', () => {
    const { rerender } = render(
      <>
        <Dialog open={true} onOpenChange={vi.fn()}>
          <DialogHeader>
            <DialogTitle>Outer Modal</DialogTitle>
          </DialogHeader>
          <div>Outer</div>
        </Dialog>
        <Dialog open={true} onOpenChange={vi.fn()}>
          <DialogHeader>
            <DialogTitle>Nested Modal</DialogTitle>
          </DialogHeader>
          <div>Nested</div>
        </Dialog>
      </>,
    );

    expect(document.body.style.overflow).toBe('hidden');

    // Closing inner modal keeps body scroll locked while outer modal stays open
    rerender(
      <>
        <Dialog open={true} onOpenChange={vi.fn()}>
          <DialogHeader>
            <DialogTitle>Outer Modal</DialogTitle>
          </DialogHeader>
          <div>Outer</div>
        </Dialog>
        <Dialog open={false} onOpenChange={vi.fn()}>
          <DialogHeader>
            <DialogTitle>Nested Modal</DialogTitle>
          </DialogHeader>
          <div>Nested</div>
        </Dialog>
      </>,
    );
    expect(document.body.style.overflow).toBe('hidden');

    // Closing outer modal restores body scroll cleanly
    rerender(
      <>
        <Dialog open={false} onOpenChange={vi.fn()}>
          <DialogHeader>
            <DialogTitle>Outer Modal</DialogTitle>
          </DialogHeader>
          <div>Outer</div>
        </Dialog>
        <Dialog open={false} onOpenChange={vi.fn()}>
          <DialogHeader>
            <DialogTitle>Nested Modal</DialogTitle>
          </DialogHeader>
          <div>Nested</div>
        </Dialog>
      </>,
    );
    expect(document.body.style.overflow).toBe('');
  });
});
