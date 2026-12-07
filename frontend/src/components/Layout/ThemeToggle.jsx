import { FiSun, FiMoon } from 'react-icons/fi';
import { getThemePref, setThemePref } from '../../theme/lightTheme';

// Tema değişince sayfa yenilenir: inline renk dönüşümünü geri almanın en temiz yolu
export default function ThemeToggle({ className = '', style = {}, compact = false }) {
  const isLight = getThemePref() === 'light';
  const toggle = () => {
    setThemePref(isLight ? 'dark' : 'light');
    window.location.reload();
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className={`theme-toggle ${className}`}
      style={style}
      title={isLight ? 'Koyu temaya geç' : 'Açık temaya geç'}
    >
      {isLight ? <FiMoon size={14} /> : <FiSun size={14} />}
      {!compact && <span>{isLight ? 'Koyu tema' : 'Açık tema'}</span>}
    </button>
  );
}
