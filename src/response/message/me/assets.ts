import { selects } from '@src/response/config';
import { onResponse } from 'alemonjs';
import { showPlayerHome } from './res';

export default onResponse(selects, e => showPlayerHome(e, 'assets'));
