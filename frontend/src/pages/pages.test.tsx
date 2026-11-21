import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router';
import { describe, it, expect, vi } from 'vitest';
import { NewInvestigation } from './NewInvestigation';
import { Dashboard } from './Dashboard';
import { InvestigationPage } from './Investigation';
function form() {
  return render(
    <MemoryRouter>
      <NewInvestigation />
    </MemoryRouter>,
  );
}
function response(data: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(data), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}
describe('investigation interface', () => {
  it('switches target modules and discloses email limitations', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      response({ username: { enabled: false } }),
    );
    form();
    await userEvent.click(screen.getByRole('button', { name: 'Email' }));
    expect(screen.getByLabelText('Email identifier')).toHaveAttribute(
      'placeholder',
      'name@example.com',
    );
    expect(screen.getByText(/No mailbox verification/)).toBeInTheDocument();
  });
  it('requires permission and validates the domain before collection', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      response({ username: { enabled: false } }),
    );
    form();
    await userEvent.click(screen.getByRole('button', { name: 'Start investigation' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Confirm');
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.type(screen.getByLabelText('Domain identifier'), 'https://bad.example');
    await userEvent.click(screen.getByRole('button', { name: 'Start investigation' }));
    expect(screen.getByRole('alert')).toHaveTextContent('valid domain');
  });
  it('shows loading and the real dashboard empty state', async () => {
    let resolve: (response: Response) => void = () => {};
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    resolve(
      new Response(
        JSON.stringify({
          investigations: 0,
          entities: 0,
          observations: 0,
          findings: 0,
          recent: [],
        }),
      ),
    );
    expect(await screen.findByText('Your next discovery starts here')).toBeInTheDocument();
  });
  it('reports API errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the API');
  });
  it('renders results and preserves the requested tab', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      response({
        id: 'test',
        target: 'example.com',
        targetType: 'domain',
        status: 'completed',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        entities: [],
        relationships: [],
        observations: [],
        findings: [],
        scans: [],
        events: [
          {
            id: '1',
            type: 'completed',
            title: 'Fixture scan completed',
            description: 'Test data only',
            eventTime: new Date().toISOString(),
          },
        ],
      }),
    );
    render(
      <MemoryRouter initialEntries={['/investigations/test?tab=Timeline']}>
        <Routes>
          <Route path="/investigations/:id" element={<InvestigationPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Fixture scan completed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Timeline' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Findings' }));
    await waitFor(() =>
      expect(screen.getByText('No classified findings')).toBeInTheDocument(),
    );
  });
});
