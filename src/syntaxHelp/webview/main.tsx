import { createRoot } from 'react-dom/client';
import { SyntaxHelp } from './SyntaxHelp';
import './syntaxHelp.css';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(<SyntaxHelp />);
}
