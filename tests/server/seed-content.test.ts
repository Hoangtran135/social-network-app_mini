// Kiểm tra chất lượng dữ liệu mẫu: nội dung ghép đủ đa dạng, ảnh luôn có và khớp chủ đề, tên nhóm không trùng.
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { topicsFor, topicIdByLabel } from '../../server/utils/topics';
import { CHECKIN_LINES, CLOSERS, GROUP_STEMS, GROUP_SUFFIXES, OPENERS, PAGE_PRODUCTS, POLL_INTROS, POLL_TAILS, QUOTE_NOTES, STATUS_MOODS, STATUS_TAILS, TOPIC_EXTRAS, checkinText, composeTopicText, pageAnnouncement, pollQuestion, quoteText, shortStatus } from '../../db/seedPhrases';
import { PAGE_NAMES, basePollQuestion, pollPostFields, reelCaption, topicText, wallMessage } from '../../db/seedContent';
import { ALL_IMAGE_URLS, CITY_IMAGE_TAG, PAGE_IMAGE_TAG, TOPIC_DATA, TOPICS, imageUrl, imagesOfTag } from '../../db/seedTopics';
import { videoTopic } from '../../db/seedVideos';

/** Gọi `make` nhiều lần và đếm số kết quả khác nhau. */
function distinctCount(make: () => string, times = 300) {
  const results = new Set<string>();
  for (let i = 0; i < times; i++) results.add(make());
  return results.size;
}

describe('Bộ ghép câu cho dữ liệu mẫu', () => {
  it('bài theo chủ đề: luôn chứa câu chính và gần như không trùng nhau', () => {
    for (const topic of TOPICS) {
      const line = TOPIC_DATA[topic].lines[0];
      expect(composeTopicText(topic, line)).toContain(line);
    }
    expect(distinctCount(() => topicText('du lịch').text)).toBeGreaterThan(250);
  });

  it('mọi cặp câu chính + câu kể thêm vẫn được gán đúng chủ đề (câu kể thêm không kéo bài sang chủ đề khác)', () => {
    const wrong: string[] = [];
    for (const topic of TOPICS) {
      for (const line of TOPIC_DATA[topic].lines) {
        for (const extra of TOPIC_EXTRAS[topic]) {
          if (!topicsFor(`${line} ${extra}`).includes(topicIdByLabel(topic) ?? '')) wrong.push(`${topic}: ${extra}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('câu mở đầu / kết / nói thêm không mang từ khoá của chủ đề nào (để không gán nhầm chủ đề cho bài)', () => {
    const neutral = [...OPENERS, ...CLOSERS, ...STATUS_TAILS, ...STATUS_MOODS, ...QUOTE_NOTES, ...POLL_INTROS, ...POLL_TAILS];
    const tagged = neutral.filter((text) => topicsFor(text).length > 0);
    expect(tagged).toEqual([]);
  });

  it('câu kể thêm chỉ mang từ khoá của đúng chủ đề của nó', () => {
    const wrong: string[] = [];
    for (const topic of TOPICS) {
      for (const extra of TOPIC_EXTRAS[topic]) {
        const others = topicsFor(extra).filter((id) => id !== topicIdByLabel(topic));
        if (others.length > 0) wrong.push(`${topic}: ${extra} → ${others.join(', ')}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('mỗi chủ đề có câu kể thêm riêng', () => {
    for (const topic of TOPICS) expect(TOPIC_EXTRAS[topic]?.length).toBeGreaterThanOrEqual(6);
  });

  it('trạng thái ngắn, trích dẫn, check-in và câu chúc lên tường có nhiều biến thể', () => {
    expect(distinctCount(shortStatus)).toBeGreaterThan(200);
    expect(distinctCount(quoteText)).toBeGreaterThan(60);
    expect(distinctCount(() => checkinText('Hội An'))).toBeGreaterThan(15);
    expect(checkinText('Đà Lạt')).toContain('Đà Lạt');
    expect(CHECKIN_LINES.every((line) => line.includes('{c}'))).toBe(true);
    expect(wallMessage('Nguyễn Văn An')).toContain('An');
    expect(wallMessage()).toMatch(/bạn/);
  });

  it('bài của trang nhắc đúng sản phẩm của trang; trang lạ vẫn có nội dung', () => {
    for (const name of PAGE_NAMES) {
      const text = pageAnnouncement(name);
      expect(PAGE_PRODUCTS[name].some((product) => text.includes(product))).toBe(true);
      expect(text).not.toMatch(/\{\w+\}/); // không còn chỗ trống chưa điền
    }
    expect(pageAnnouncement('Trang không có trong danh sách')).toContain('sản phẩm mới');
  });

  it('bài thăm dò: câu hỏi có câu dẫn khác nhau nhưng vẫn tìm lại được câu hỏi gốc', () => {
    const { content, poll } = pollPostFields(['a', 'b', 'c', 'd']);
    const question = basePollQuestion(content);
    expect(content).toContain(question);
    expect(poll.options.length).toBeGreaterThanOrEqual(3);
    expect(basePollQuestion(pollQuestion(question))).toBe(question);
    expect(basePollQuestion('Câu không có trong kho')).toBe('Câu không có trong kho');
    expect(distinctCount(() => pollQuestion('Bạn thích gì?'), 200)).toBeGreaterThan(20);
  });

  it('chú thích reel có hashtag chủ đề và #reel', () => {
    const caption = reelCaption('ẩm thực');
    expect(caption).toContain('#ẩmthực');
    expect(caption).toContain('#reel');
  });

  it('đủ tên nhóm khác nhau để tạo 300 nhóm', () => {
    const names = new Set<string>();
    for (const stems of Object.values(GROUP_STEMS)) {
      for (const stem of stems) for (const suffix of GROUP_SUFFIXES) names.add(`${stem} ${suffix}`);
    }
    expect(names.size).toBeGreaterThanOrEqual(300);
    expect(Object.keys(GROUP_STEMS).sort()).toEqual([...TOPICS].sort());
  });
});

describe('Kho ảnh và video mẫu', () => {
  it('mọi từ khoá ảnh đang dùng đều có ít nhất 2 ảnh (tính cả từ khoá gần nghĩa)', () => {
    const tags = new Set<string>([...Object.values(PAGE_IMAGE_TAG), ...Object.values(CITY_IMAGE_TAG)]);
    for (const topic of TOPICS) {
      for (const tag of [...TOPIC_DATA[topic].lineTags, ...TOPIC_DATA[topic].imageTags]) tags.add(tag);
    }
    const thin = [...tags].filter((tag) => imagesOfTag(tag).length < 2);
    expect(thin).toEqual([]);
  });

  it('imageUrl luôn trả về ảnh trong kho, kể cả từ khoá không tồn tại', () => {
    expect(ALL_IMAGE_URLS.has(imageUrl('reading', 3))).toBe(true); // "reading" đã hết ảnh riêng → mượn "bookshelf"
    expect(ALL_IMAGE_URLS.has(imageUrl('khong-co-tu-khoa-nay', 7))).toBe(true);
  });

  it('tra được chủ đề của video trong kho; video lạ thì không có chủ đề', () => {
    const videos = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'db', 'seedVideos.json'), 'utf8'));
    expect(videoTopic(videos['du-lich'][0].url)).toBe('du lịch');
    expect(videoTopic('https://example.com/khong-co.webm')).toBeUndefined();
  });
});
