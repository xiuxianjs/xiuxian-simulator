import { onResponse } from 'alemonjs';
import { selects } from '@src/response/config';
import { departure } from '../departureView';
export default onResponse(selects, e => departure(e, false));
