// -----------------------------------------------------------------------------
// Scene action handlers (manifest `scene_actions`, Gladys 5.1+).
//
// `get_tuners`: how many tuners are free, what they play, with a sentence
// for a message or a spoken announcement ("is the TV recorder free tonight?").
// `get_stream_url`: the stream link of a channel, from the lineup of the box,
// for a media player action or a message. `start_channel_scan`: a new
// channel scan, only when allowed in the configuration (it stops the TV).
// The `device` field (a box or one of its tuners) may stay empty with one box.
// -----------------------------------------------------------------------------

export const SCENE_ACTIONS = {
  async get_tuners(hub, { fields = {} }) {
    return hub.tunersSummary(fields.device);
  },

  async get_stream_url(hub, { fields = {} }) {
    const { box, channel } = await hub.streamUrl(fields.device, fields.channel);
    return {
      box: hub.displayName(box),
      channel: `${channel.number} ${channel.name}`.trim(),
      url: channel.url,
    };
  },

  async start_channel_scan(hub, { fields = {} }) {
    const box = await hub.startChannelScan(fields.device);
    return { box: hub.displayName(box) };
  },
};
