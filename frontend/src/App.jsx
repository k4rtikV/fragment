import { Link, Route, Routes } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { Toaster } from 'sonner';
import { useTheme } from './hooks/useTheme.js';
import { FoundationPage } from './pages/FoundationPage.jsx';
import styles from './App.module.css';

export default function App() {
  const { theme, toggleTheme } = useTheme();

  return (
    <>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.wordmark} to="/" aria-label="Fragment home">
            fragment<span>.</span>
          </Link>
          <button
            type="button"
            className={styles.themeButton}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <Routes>
          <Route path="/" element={<FoundationPage />} />
          <Route
            path="*"
            element={
              <section className={styles.notFound}>
                <h1>Page not found</h1>
                <Link to="/">Return home</Link>
              </section>
            }
          />
        </Routes>
      </main>
      <Toaster theme={theme} position="bottom-right" richColors />
    </>
  );
}
