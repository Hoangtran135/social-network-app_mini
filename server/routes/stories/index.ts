import { Router, Request, RequestHandler, Response } from 'express';
import { StoryModel } from '../../models/Story';
import { requireAuth } from '../../jwtAuth';
import { validate, createStorySchema, reactStorySchema } from '../../validation';
import { createNotification } from '../../services/createNotification';
import { storyToJson, getId, Doc } from '../../format';
import {
  canView,
  canViewContent,
  emitToAllowedViewers,
  getFriendAndBlockedIds,
} from '../../rules/privacyRules';
import { getCloseness } from '../../recommend/closeness';
import { toggleStoryReaction } from '../../utils/atomicUpdates';
import { sortStories } from './sortStories';

// API story (/api/stories): xem các story còn hạn, đăng (hết hạn sau 24 giờ), xoá, ghi nhận người đã xem, thả cảm xúc nhanh.
// Thứ tự hiển thị: xem sortStories.ts.

export const storiesRouter = Router();
storiesRouter.use(requireAuth);

const DAY_MS = 24 * 3_600_000;
const STORY_NOT_FOUND = 'Không tìm thấy story.';
const POPULATE_STORY = ['user', 'viewers.user', 'reactions.user'];
function notExpired() {
  return { expiresAt: { $gt: new Date() } };
}

/** Middleware: story phải còn hạn và mình được xem, nếu không thì 404. Story tìm được để ở res.locals.story. */
const withVisibleStory: RequestHandler = async (req, res, next) => {
  const story = await StoryModel.findOne({ _id: req.params.id, ...notExpired() });
  if (!story || !(await canView(getId(story.user), req.userId, story.privacy))) {
    return res.status(404).json({ error: STORY_NOT_FOUND });
  }
  res.locals.story = story;
  next();
};

/** Đọc lại story (kèm tên, ảnh người xem) rồi trả về cho người đang gọi API. */
async function sendUpdatedStory(req: Request, res: Response) {
  const story = await StoryModel.findById(req.params.id).populate(POPULATE_STORY);
  res.json({ story: storyToJson(story, req.userId) });
}

/** Các story còn hạn mà mình được xem, đã xếp theo độ ưu tiên. */
storiesRouter.get('/', async (req, res) => {
  const me = req.userId;
  const [stories, { friendIds, blockedIds }, closeness] = await Promise.all([
    StoryModel.find(notExpired()).sort({ createdAt: -1 }).populate(POPULATE_STORY),
    getFriendAndBlockedIds(me),
    getCloseness(me),
  ]);
  const visible = stories.filter((story: Doc) =>
    canViewContent(getId(story.user), me, story.privacy, friendIds, blockedIds)
  );
  const sorted = sortStories(visible, me, closeness);
  res.json({ stories: sorted.map((story) => storyToJson(story, me)) });
});

/** Đăng story. */
storiesRouter.post('/', validate(createStorySchema), async (req, res) => {
  const expiresAt = new Date(Date.now() + DAY_MS);
  const story = await StoryModel.create({ ...req.body, user: req.userId, expiresAt });
  await story.populate('user');
  const json = storyToJson(story);
  res.json({ story: json });
  await emitToAllowedViewers(story.privacy, req.userId, 'story:new', { story: json });
});

/** Xoá story của mình. */
storiesRouter.delete('/:id', async (req, res) => {
  const story = await StoryModel.findById(req.params.id);
  if (!story) return res.status(404).json({ error: STORY_NOT_FOUND });
  if (getId(story.user) !== req.userId) return res.status(403).json({ error: 'Bạn không có quyền xoá story này.' });
  await story.deleteOne();
  res.json({ ok: true });
  await emitToAllowedViewers(story.privacy, req.userId, 'story:delete', { storyId: story.id });
});

/** Đánh dấu đã xem. Mỗi người chỉ tính một lần; chủ story xem tin của chính mình thì không tính. */
storiesRouter.post('/:id/view', withVisibleStory, async (req, res) => {
  const { story } = res.locals;
  const me = req.userId;
  if (getId(story.user) !== me) {
    const notSeenYet = { _id: story._id, 'viewers.user': { $ne: me } };
    await StoryModel.updateOne(notSeenYet, { $push: { viewers: { user: me, viewedAt: new Date() } } });
  }
  await sendUpdatedStory(req, res);
});

/** Thả cảm xúc nhanh lên story của người khác: bấm lại emoji cũ thì bỏ, emoji khác thì đổi. Chủ story chỉ nhận thông báo lần đầu. */
storiesRouter.post('/:id/react', validate(reactStorySchema), withVisibleStory, async (req, res) => {
  const { story } = res.locals;
  const { emoji } = req.body;
  const me = req.userId;
  const ownerId = getId(story.user);
  if (ownerId === me) return res.status(400).json({ error: 'Bạn không thể thả cảm xúc lên story của chính mình.' });

  // returnDocument 'before': nhận lại bản TRƯỚC khi sửa, để biết đây có phải cảm xúc đầu tiên của mình không
  const before = await StoryModel.findOneAndUpdate({ _id: story._id }, toggleStoryReaction(me, emoji), {
    updatePipeline: true,
    returnDocument: 'before',
  });
  const hadReaction = before?.reactions.some((reaction: Doc) => getId(reaction.user) === me);
  if (!hadReaction) {
    await createNotification({
      user: ownerId,
      actor: me,
      type: 'like',
      content: `đã bày tỏ cảm xúc ${emoji} về tin của bạn`,
      targetId: me,
      targetType: 'profile',
    });
  }
  await sendUpdatedStory(req, res);
});
