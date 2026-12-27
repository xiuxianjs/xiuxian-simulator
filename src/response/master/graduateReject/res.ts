import { onResponse } from 'alemonjs';
import { selects } from '@src/response/config';
import { graduation } from '../graduationView';
export default onResponse(selects, e => graduation(e, 'reject'));
