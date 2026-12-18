import React from 'react';
import { Link } from 'react-router-dom';

interface UserLinksProps {
  users: { id: string; name: string }[];
}

/** Danh sách tên người dùng dạng link, cách nhau bằng dấu phẩy (vd "cùng với A, B"). */
export const UserLinks: React.FC<UserLinksProps> = ({ users }) => (
  <>
    {users.map((user, index) => (
      <React.Fragment key={user.id}>
        {index > 0 && ', '}
        <Link to={`/profile/${user.id}`} className="font-semibold text-blue-600 hover:underline">
          {user.name}
        </Link>
      </React.Fragment>
    ))}
  </>
);
