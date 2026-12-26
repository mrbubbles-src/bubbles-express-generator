import { Router } from 'express';
import * as notes from '../controllers/notes.{{ext}}';
// {{#middleware}}
import { validateTitle } from '../middleware/validate-title.{{ext}}';
// {{/middleware}}
// {{#crud}}
import { validateId } from '../middleware/validate-id.{{ext}}';
// {{/crud}}

const router = Router();

router.get('/', notes.listNotes);
// {{#routing}}
router.post('/', notes.createNote);
// {{/routing}}
// {{#middleware}}
router.post('/', validateTitle, notes.createNote);
// {{/middleware}}
// {{#crud}}
router.get('/:id', validateId, notes.getNote);
router.patch('/:id', validateId, validateTitle, notes.updateNote);
router.delete('/:id', validateId, notes.deleteNote);
// {{/crud}}

export default router;
