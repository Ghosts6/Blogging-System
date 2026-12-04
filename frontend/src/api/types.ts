export interface User {
  id: number;
  username: string;
  avatar: string | null;
}

export interface Category {
  id: number;
  name: string;
  article_count: number | null;
}

export type ArticleStatus = "draft" | "published";

export interface Article {
  id: number;
  title: string;
  content: string;
  author: User;
  published_date: string;
  tags: string | null;
  status: ArticleStatus;
  categories: Category[];
  cover_image: string | null;
  comment_count: number;
}

export interface ArticleInput {
  title: string;
  content: string;
  tags: string;
  status: ArticleStatus;
  categories: number[];
}

export interface Comment {
  id: number;
  article_id: number;
  user: User;
  content: string;
  created_at: string;
}

export interface FAQ {
  id: number;
  question: string;
  answer: string;
  created_by: User;
}

export interface Profile {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  bio: string;
  website: string;
  avatar: string | null;
  date_joined: string;
  article_count: number;
}

export interface Me extends Profile {
  email: string;
}

export interface Tag {
  name: string;
  count: number;
}

export interface Diagnostics {
  django_version: string;
  python_version: string;
  article_count: number;
  user_count: number;
  comment_count: number;
}

export interface ArticleQuery {
  author?: string;
  category?: string;
  tags?: string;
  search?: string;
  status?: ArticleStatus;
  sort?: "newest" | "oldest";
  skip?: number;
  limit?: number;
}
