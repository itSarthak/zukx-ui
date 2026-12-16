import handler from "vinext/server/fetch-handler";
import {
  readershipBindings,
  type ReadershipBindings,
} from "./src/features/readership/rate-limit";

const worker = {
  fetch(request: Request, env: ReadershipBindings, context: unknown) {
    return readershipBindings.run(env, () =>
      handler.fetch(request, env, context),
    );
  },
};

export default worker;
