import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ModeEleve from '../ModeEleve';
import { clearProgress, getProgress, saveDictation } from '@/lib/db';
import { EXAMPLE_DICTATION } from '@/lib/example';
import type { Dictation } from '@/lib/types';

const SEGMENTS = ['Le petit chat', 'dormait sur le fauteuil,', 'près de la fenêtre.'];

const dictation: Dictation = {
  id: 'test-1',
  title: 'Dictée du lundi',
  createdAt: 1,
  updatedAt: 1,
  sourceText: SEGMENTS.join(' '),
  segments: SEGMENTS.map((text, index) => ({ id: `s${index}`, text })),
  speech: { rate: 0.85, repeatAfterMs: 0 },
  showWordCount: true,
  allowReveal: false,
};

const spoken: string[] = [];

function renderPupilScreen() {
  return render(
    <MemoryRouter initialEntries={[`/eleve/${dictation.id}`]}>
      <Routes>
        <Route path="/eleve/:id" element={<ModeEleve />} />
        <Route path="/" element={<p>bibliothèque</p>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(async () => {
  spoken.length = 0;
  vi.stubGlobal('speechSynthesis', {
    cancel: vi.fn(),
    getVoices: () => [],
    speak: (utterance: SpeechSynthesisUtterance) => {
      spoken.push(utterance.text);
      utterance.onend?.(new Event('end') as SpeechSynthesisEvent);
    },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      text: string;
      lang = '';
      rate = 1;
      voice: unknown = null;
      onend: ((event: Event) => void) | null = null;
      onerror: ((event: Event) => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
  );
  await saveDictation(dictation);
  // fake-indexeddb is shared across the tests in this file: a pupil's progress
  // from the previous test would otherwise leak into the next one.
  await clearProgress(dictation.id);
});

describe('Mode élève', () => {
  it('plays the example of the blog without saving anything', async () => {
    render(
      <MemoryRouter initialEntries={['/eleve/exemple']}>
        <Routes>
          <Route path="/eleve/exemple" element={<ModeEleve example={EXAMPLE_DICTATION} />} />
        </Routes>
      </MemoryRouter>
    );
    const total = EXAMPLE_DICTATION.segments.length;
    const buttons = screen.getAllByRole('button', { name: /Écouter la partie/ });
    expect(buttons).toHaveLength(total);
    await userEvent.click(buttons[0]);
    expect(await screen.findByText(`1 sur ${total} écoutée`)).toBeInTheDocument();
    expect((await getProgress(EXAMPLE_DICTATION.id)).listened).toEqual([]);
    // Opened on its own, it leads to the tool.
    expect(screen.getByRole('button', { name: 'Quitter la dictée' })).toBeInTheDocument();
  });

  it('shows one numbered button per part', async () => {
    renderPupilScreen();
    expect(await screen.findByText('Partie 1')).toBeInTheDocument();
    expect(screen.getByText('Partie 2')).toBeInTheDocument();
    expect(screen.getByText('Partie 3')).toBeInTheDocument();
  });

  /**
   * The whole point of the tool: this is a dictation. If the text reaches the
   * DOM the pupil can read it instead of writing it, and the exercise is void.
   */
  it('never puts the text of a part in the DOM', async () => {
    const { container } = renderPupilScreen();
    await screen.findByText('Partie 1');

    const markup = container.innerHTML;
    for (const segment of SEGMENTS) {
      expect(markup).not.toContain(segment);
    }
    for (const word of ['chat', 'fauteuil', 'fenêtre', 'dormait']) {
      expect(markup).not.toContain(word);
    }
  });

  it('shows the word count without revealing the words', async () => {
    renderPupilScreen();
    expect(await screen.findByText('3 mots')).toBeInTheDocument();
  });

  it('speaks the part when its button is tapped, and again on a second tap', async () => {
    const user = userEvent.setup();
    renderPupilScreen();

    await user.click(await screen.findByRole('button', { name: /Écouter la partie 1/ }));
    expect(spoken).toEqual([SEGMENTS[0]]);

    await user.click(screen.getByRole('button', { name: /Écouter la partie 1/ }));
    expect(spoken).toEqual([SEGMENTS[0], SEGMENTS[0]]);
  });

  it('marks a part as listened and remembers it', async () => {
    const user = userEvent.setup();
    renderPupilScreen();

    await user.click(await screen.findByRole('button', { name: /Écouter la partie 2/ }));

    expect(
      await screen.findByRole('button', { name: /Écouter la partie 2, déjà écoutée/ })
    ).toBeInTheDocument();
    await waitFor(async () => {
      expect((await getProgress(dictation.id)).listened).toContain('s1');
    });
  });

  it('tracks progress towards the whole dictation', async () => {
    const user = userEvent.setup();
    renderPupilScreen();

    const bar = await screen.findByRole('progressbar', { name: 'Progression de la dictée' });
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '3');

    await user.click(screen.getByRole('button', { name: /Écouter la partie 1/ }));
    await waitFor(() => expect(bar).toHaveAttribute('aria-valuenow', '1'));
  });

  it('congratulates the pupil once every part has been heard', async () => {
    const user = userEvent.setup();
    renderPupilScreen();

    for (const index of [1, 2, 3]) {
      await user.click(
        await screen.findByRole('button', { name: new RegExp(`Écouter la partie ${index}`) })
      );
    }

    expect(await screen.findByText(/Bravo/)).toBeInTheDocument();
  });

  it('lets the pupil leave to the library and back with a single tap', async () => {
    const user = userEvent.setup();
    renderPupilScreen();
    await screen.findByText('Partie 1');

    // No lock any more: one tap returns to the library, so the pupil can come
    // and go from the dictation freely.
    await user.click(screen.getByRole('button', { name: /Quitter la dictée/ }));
    expect(await screen.findByText('bibliothèque')).toBeInTheDocument();
  });
});

describe('Mode élève from a DysAdapt locker', () => {
  const ASSIGNMENT = 'assign-1';
  let progressSent: { url: string; listened: string[] }[];
  let fetched: string[];
  // The session DysAdapt answers: a teacher previewing the locker, or nobody
  // (a student who opened their locker with their code).
  let session: unknown;
  let studentStatus: number;

  function renderFromLocker() {
    return render(
      <MemoryRouter initialEntries={[`/eleve/casier/${ASSIGNMENT}`]}>
        <Routes>
          <Route path="/eleve/casier/:assignmentId" element={<ModeEleve />} />
        </Routes>
      </MemoryRouter>
    );
  }

  const pupil = {
    assignment_id: ASSIGNMENT,
    dictation_id: 'dict-1',
    profile_id: 'lea',
    title: 'Dictée du casier',
    segments: SEGMENTS.map((text, index) => ({ id: `s${index}`, text })),
    speech: { rate: 0.85, voice_uri: null, repeat_after_ms: 0, speak_punctuation: true },
    show_word_count: false,
    listened: ['s0'],
  };

  beforeEach(() => {
    progressSent = [];
    fetched = [];
    session = {};
    studentStatus = 200;
    localStorage.clear();
    vi.stubGlobal('fetch', (url: string, init: RequestInit = {}) => {
      fetched.push(url);
      if (url === '/api/auth/session') {
        return Promise.resolve(new Response(JSON.stringify(session)));
      }
      if (url.endsWith('/progress')) {
        progressSent.push({ url, listened: JSON.parse(String(init.body)).listened });
        return Promise.resolve(new Response(JSON.stringify({ listened: [] })));
      }
      const status = url.startsWith('/api/eleve/') ? studentStatus : 200;
      return Promise.resolve(new Response(JSON.stringify(pupil), { status }));
    });
  });

  it("resumes the pupil's progress from the account and never shows the text", async () => {
    const { container } = renderFromLocker();

    expect(
      await screen.findByRole('button', { name: /Écouter la partie 1, déjà écoutée/ })
    ).toBeInTheDocument();
    for (const word of ['chat', 'fauteuil', 'fenêtre']) {
      expect(container.innerHTML).not.toContain(word);
    }
  });

  it('opens it with the access code when no teacher is signed in', async () => {
    const user = userEvent.setup();
    renderFromLocker();

    await user.click(await screen.findByRole('button', { name: /Écouter la partie 3/ }));

    await waitFor(() =>
      expect(progressSent).toEqual([
        { url: `/api/eleve/dictations/${ASSIGNMENT}/progress`, listened: ['s0', 's2'] },
      ])
    );
    expect(fetched).toContain(`/api/eleve/dictations/${ASSIGNMENT}`);
    expect(fetched.some((url) => url.startsWith('/api/backend/'))).toBe(false);
  });

  it("goes through the teacher's session when one is signed in", async () => {
    session = { user: { id: 'teacher-1' } };
    const user = userEvent.setup();
    renderFromLocker();

    await user.click(await screen.findByRole('button', { name: /Écouter la partie 3/ }));

    await waitFor(() =>
      expect(progressSent).toEqual([
        {
          url: `/api/backend/services/dictation-assignments/${ASSIGNMENT}/progress`,
          listened: ['s0', 's2'],
        },
      ])
    );
    expect(fetched.some((url) => url.startsWith('/api/eleve/'))).toBe(false);
  });

  it('sends a student without a working code to type it again', async () => {
    studentStatus = 401;
    renderFromLocker();

    expect(await screen.findByText('Ouvre ton casier avec ton code.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Taper mon code' })).toBeInTheDocument();
  });
});
